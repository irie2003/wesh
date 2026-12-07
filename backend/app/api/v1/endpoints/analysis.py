from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import check_database_connection, get_db
from app.models import (
    CompanyDocument,
    Notification,
    Tender,
    TenderAnalysis,
    TenderAttachment,
    TenderStatus,
)
from app.schemas.analysis import (
    AnalysisStatusResponse,
    ExtractedDeadlineOut,
    TenderAnalysisOut,
)
from app.services.ai import (
    LLMAnalyzerService,
    LLMConfigurationError,
    LLMServiceError,
)
from app.services.ocr import DocumentExtractionService

router = APIRouter(prefix="/analysis", tags=["Analyse IA"])

MAX_TENDER_FILE_BYTES = 20 * 1024 * 1024


def _get_tender_docs_dir() -> Path:
    root = (Path(settings.upload_dir).resolve() / "tender_docs").resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def _to_analysis_out(
    analysis: TenderAnalysis, extraction_method: str | None = None
) -> TenderAnalysisOut:
    raw_deadlines = analysis.extracted_deadlines or []
    deadlines = [
        ExtractedDeadlineOut(
            label=str(item.get("label", "Échéance")),
            date_text=str(item.get("date_text", item.get("date", "—"))),
        )
        for item in raw_deadlines
        if isinstance(item, dict)
    ]

    return TenderAnalysisOut(
        id=analysis.id,
        tender_id=analysis.tender_id,
        tender_title=analysis.tender.title if analysis.tender else f"AO #{analysis.tender_id}",
        tender_organization=analysis.tender.organization if analysis.tender else "—",
        tender_sector=analysis.tender.sector if analysis.tender else "IT",
        relevance_score=analysis.relevance_score,
        summary=analysis.summary,
        key_requirements=list(analysis.key_requirements or []),
        eligibility_conditions=list(analysis.eligibility_conditions or []),
        extracted_deadlines=deadlines,
        risks_and_alerts=list(analysis.risks_and_alerts or []),
        model_used=analysis.model_used,
        extraction_method=extraction_method,
        analyzed_at=analysis.analyzed_at,
    )


@router.get("/status", response_model=AnalysisStatusResponse)
def get_analysis_status(db: Session = Depends(get_db)) -> AnalysisStatusResponse:
    analyses_out: list[TenderAnalysisOut] = []
    if check_database_connection():
        rows = db.scalars(
            select(TenderAnalysis)
            .options(selectinload(TenderAnalysis.tender))
            .order_by(TenderAnalysis.analyzed_at.desc())
        ).all()
        analyses_out = [_to_analysis_out(row) for row in rows]

    return AnalysisStatusResponse(
        llm_configured=settings.llm_configured,
        llm_model=settings.llm_model,
        ocr_pipeline_ready=True,
        analyses=analyses_out,
    )


@router.get("", response_model=list[TenderAnalysisOut])
def list_analyses(db: Session = Depends(get_db)) -> list[TenderAnalysisOut]:
    if not check_database_connection():
        return []
    rows = db.scalars(
        select(TenderAnalysis)
        .options(selectinload(TenderAnalysis.tender))
        .order_by(TenderAnalysis.analyzed_at.desc())
    ).all()
    return [_to_analysis_out(row) for row in rows]


@router.get("/{tender_id}", response_model=TenderAnalysisOut)
def get_tender_analysis(tender_id: int, db: Session = Depends(get_db)) -> TenderAnalysisOut:
    row = db.scalar(
        select(TenderAnalysis)
        .options(selectinload(TenderAnalysis.tender))
        .where(TenderAnalysis.tender_id == tender_id)
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Aucune analyse IA disponible pour cet appel d'offres.",
        )
    return _to_analysis_out(row)


@router.post("/analyze", response_model=TenderAnalysisOut)
async def analyze_tender_document(
    tender_id: int | None = Form(default=None),
    raw_text: str | None = Form(default=None),
    company_profile: str | None = Form(default=None),
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
) -> TenderAnalysisOut:
    if not check_database_connection():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données PostgreSQL indisponible.",
        )

    tender: Tender | None = None
    if tender_id is not None:
        tender = db.scalar(
            select(Tender)
            .options(selectinload(Tender.attachments), selectinload(Tender.analysis))
            .where(Tender.id == tender_id)
        )
        if tender is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Appel d'offres introuvable.",
            )

    extraction_method: str | None = None
    extracted_file_text = ""
    stored_file_info: tuple[str, str, str | None] | None = None

    if file is not None and file.filename:
        content = await file.read()
        if not content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Le document envoyé est vide.",
            )
        if len(content) > MAX_TENDER_FILE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Le fichier dépasse la taille maximale autorisée (20 Mo).",
            )

        extractor = DocumentExtractionService()
        try:
            extraction = extractor.extract_from_bytes(content, file.filename)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Erreur lors de l'extraction du document : {exc}",
            ) from exc

        extracted_file_text = extraction.text
        extraction_method = extraction.method

        docs_dir = _get_tender_docs_dir()
        original_name = Path(file.filename).name
        target_path = (docs_dir / f"{uuid4().hex}{Path(original_name).suffix}").resolve()
        if not target_path.is_relative_to(docs_dir):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nom de fichier invalide.")
        target_path.write_bytes(content)
        stored_file_info = (original_name, str(target_path), file.content_type)

    text_blocks: list[str] = []
    if tender is not None:
        text_blocks.append(
            f"Intitulé : {tender.title}\nOrganisation : {tender.organization}\nSecteur : {tender.sector}\nVille : {tender.city or 'Côte d Ivoire'}"
        )
        if tender.description:
            text_blocks.append(f"Description :\n{tender.description}")
        for att in tender.attachments:
            if att.extracted_text:
                text_blocks.append(f"Pièce jointe ({att.filename}) :\n{att.extracted_text}")

    if extracted_file_text:
        text_blocks.append(f"Document importé :\n{extracted_file_text}")
    if raw_text and raw_text.strip():
        text_blocks.append(f"Texte saisi :\n{raw_text.strip()}")

    combined_text = "\n\n".join(text_blocks).strip()
    if not combined_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fournissez un document (PDF/image/texte), un texte TdR, ou sélectionnez un appel d'offres déjà renseigné.",
        )

    # Enrichir automatiquement le contexte entreprise avec les documents du coffre-fort
    company_docs = db.scalars(select(CompanyDocument)).all()
    docs_summary = ", ".join(f"{d.title} ({d.category})" for d in company_docs[:15])
    profile_parts = []
    if company_profile and company_profile.strip():
        profile_parts.append(company_profile.strip())
    if docs_summary:
        profile_parts.append(f"Pièces disponibles dans le coffre-fort : {docs_summary}")
    full_company_context = "\n".join(profile_parts) if profile_parts else None

    analyzer = LLMAnalyzerService()
    try:
        ai_result = analyzer.analyze_document(combined_text, company_context=full_company_context)
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if tender is None:
        fallback_title = (
            (stored_file_info[0] if stored_file_info else None)
            or "Appel d'offres analysé par IA"
        )
        tender = Tender(
            title=(ai_result.get("detected_title") or fallback_title)[:300],
            organization=(ai_result.get("detected_organization") or "Organisation privée (à préciser)")[:200],
            sector=(ai_result.get("detected_sector") or "IT & Solutions Numériques")[:120],
            country="Côte d'Ivoire",
            description=ai_result.get("summary"),
            status=TenderStatus.ANALYZED,
        )
        db.add(tender)
        db.flush()
    elif tender.status == TenderStatus.DETECTED:
        tender.status = TenderStatus.ANALYZED

    if stored_file_info is not None:
        orig_name, file_path, mime_type = stored_file_info
        db.add(
            TenderAttachment(
                tender_id=tender.id,
                filename=orig_name,
                file_path=file_path,
                mime_type=mime_type,
                extracted_text=extracted_file_text,
            )
        )

    analysis = db.scalar(select(TenderAnalysis).where(TenderAnalysis.tender_id == tender.id))
    if analysis is None:
        analysis = TenderAnalysis(tender_id=tender.id)
        db.add(analysis)

    analysis.relevance_score = ai_result.get("relevance_score")
    analysis.summary = ai_result.get("summary")
    analysis.key_requirements = ai_result.get("key_requirements")
    analysis.eligibility_conditions = ai_result.get("eligibility_conditions")
    analysis.extracted_deadlines = ai_result.get("extracted_deadlines")
    analysis.risks_and_alerts = ai_result.get("risks_and_alerts")
    analysis.model_used = ai_result.get("model_used")

    db.add(
        Notification(
            title="Analyse IA terminée",
            message=f"Analyse complétée pour « {tender.title} » (score : {round(analysis.relevance_score or 0)}/100).",
            level="info",
        )
    )

    db.commit()
    db.refresh(analysis)
    loaded = db.scalar(
        select(TenderAnalysis)
        .options(selectinload(TenderAnalysis.tender))
        .where(TenderAnalysis.id == analysis.id)
    )
    assert loaded is not None
    return _to_analysis_out(loaded, extraction_method=extraction_method)
