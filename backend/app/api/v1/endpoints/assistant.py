from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import check_database_connection, get_db
from app.models import CompanyDocument, Tender
from app.schemas.assistant import AssistantChatRequest, AssistantChatResponse
from app.services.ai import (
    LLMAnalyzerService,
    LLMConfigurationError,
    LLMServiceError,
)

router = APIRouter(prefix="/assistant", tags=["Assistant IA"])


@router.get("/capabilities")
def get_assistant_capabilities() -> dict:
    llm_ok = settings.llm_configured
    return {
        "llm_configured": llm_ok,
        "model": settings.llm_model,
        "interactive_chat_ready": llm_ok,
        "message": (
            f"Assistant {settings.llm_model} prêt à répondre sur vos appels d'offres et dossiers."
            if llm_ok
            else "Configurez LLM_API_KEY dans .env pour activer l'assistant."
        ),
    }


@router.post("/chat", response_model=AssistantChatResponse)
def chat_with_assistant(
    payload: AssistantChatRequest,
    db: Session = Depends(get_db),
) -> AssistantChatResponse:
    context_parts: list[str] = []
    db_ok = check_database_connection()

    if db_ok and payload.tender_id is not None:
        tender = db.scalar(
            select(Tender)
            .options(selectinload(Tender.analysis), selectinload(Tender.attachments))
            .where(Tender.id == payload.tender_id)
        )
        if tender is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Appel d'offres sélectionné introuvable.",
            )

        context_parts.append(
            f"Appel d'offres sélectionné :\n"
            f"- Référence : {tender.reference or 'Non précisée'}\n"
            f"- Intitulé : {tender.title}\n"
            f"- Organisation : {tender.organization}\n"
            f"- Secteur : {tender.sector}\n"
            f"- Ville : {tender.city or 'Côte d Ivoire'}\n"
            f"- Échéance : {tender.deadline_at.isoformat() if tender.deadline_at else 'Non renseignée'}\n"
            f"- Description : {tender.description or 'Non renseignée'}"
        )

        if tender.analysis is not None:
            context_parts.append(
                f"Analyse IA existante :\n"
                f"- Score de pertinence : {tender.analysis.relevance_score}/100\n"
                f"- Synthèse : {tender.analysis.summary}\n"
                f"- Exigences clés : {tender.analysis.key_requirements}\n"
                f"- Conditions d'éligibilité : {tender.analysis.eligibility_conditions}\n"
                f"- Échéances extraites : {tender.analysis.extracted_deadlines}\n"
                f"- Risques & alertes : {tender.analysis.risks_and_alerts}"
            )

        for att in tender.attachments[:2]:
            if att.extracted_text:
                context_parts.append(
                    f"Extrait du document {att.filename} :\n{att.extracted_text[:8000]}"
                )
    elif db_ok:
        recent_tenders = db.scalars(select(Tender).order_by(Tender.created_at.desc()).limit(10)).all()
        if recent_tenders:
            lines = [
                f"- [#{t.id}] {t.title} ({t.organization}, secteur {t.sector}, statut {t.status.value})"
                for t in recent_tenders
            ]
            context_parts.append("Appels d'offres suivis actuellement :\n" + "\n".join(lines))

    if db_ok:
        docs = db.scalars(select(CompanyDocument).limit(15)).all()
        if docs:
            doc_lines = [f"- {d.title} ({d.category})" for d in docs]
            context_parts.append("Documents entreprise disponibles :\n" + "\n".join(doc_lines))

    context_text = "\n\n".join(context_parts) if context_parts else None
    history = [{"role": item.role, "content": item.content} for item in payload.history[-10:]]

    service = LLMAnalyzerService()
    try:
        reply = service.chat_assistant(
            message=payload.message,
            context_text=context_text,
            history=history,
        )
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except LLMServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return AssistantChatResponse(
        reply=reply,
        model_used=settings.llm_model,
        tender_id=payload.tender_id,
        context_used=bool(context_text),
    )
