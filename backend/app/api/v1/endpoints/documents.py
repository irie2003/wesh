from datetime import datetime
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import check_database_connection, get_db
from app.models import CompanyDocument
from app.schemas.document import CompanyDocumentListResponse, CompanyDocumentOut

router = APIRouter(prefix="/documents", tags=["Documents entreprise"])

MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 Mo


def _get_upload_root() -> Path:
    root = Path(settings.upload_dir).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


@router.get("", response_model=CompanyDocumentListResponse)
def list_company_documents(
    category: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> CompanyDocumentListResponse:
    if not check_database_connection():
        return CompanyDocumentListResponse(items=[], total=0, status="database_unavailable")

    stmt = select(CompanyDocument)
    if category and category.strip():
        stmt = stmt.where(CompanyDocument.category == category.strip())

    docs = db.scalars(stmt.order_by(CompanyDocument.uploaded_at.desc())).all()
    items = [CompanyDocumentOut.model_validate(doc) for doc in docs]
    return CompanyDocumentListResponse(items=items, total=len(items), status="ok")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=CompanyDocumentOut)
async def upload_company_document(
    title: str = Form(..., min_length=2, max_length=200),
    category: str = Form(..., min_length=2, max_length=100),
    expires_at: datetime | None = Form(default=None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> CompanyDocumentOut:
    if not check_database_connection():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données PostgreSQL indisponible.",
        )

    original_name = Path(file.filename or "document").name
    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Le fichier envoyé est vide.",
        )
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="La taille du document dépasse la limite de 20 Mo.",
        )

    upload_root = _get_upload_root()
    suffix = Path(original_name).suffix
    stored_name = f"{uuid4().hex}{suffix}"
    target_path = (upload_root / stored_name).resolve()
    if not target_path.is_relative_to(upload_root):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nom de fichier invalide.")

    target_path.write_bytes(content)

    doc = CompanyDocument(
        title=title.strip(),
        category=category.strip(),
        filename=original_name,
        file_path=str(target_path),
        expires_at=expires_at,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return CompanyDocumentOut.model_validate(doc)


@router.get("/{document_id}/download")
def download_company_document(document_id: int, db: Session = Depends(get_db)) -> FileResponse:
    doc = db.get(CompanyDocument, document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document introuvable.")

    upload_root = _get_upload_root()
    file_path = Path(doc.file_path).resolve()
    if not file_path.is_relative_to(upload_root) or not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Fichier physique introuvable sur le serveur.",
        )

    return FileResponse(path=file_path, filename=doc.filename)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_company_document(document_id: int, db: Session = Depends(get_db)) -> None:
    doc = db.get(CompanyDocument, document_id)
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document introuvable.")

    upload_root = _get_upload_root()
    file_path = Path(doc.file_path).resolve()
    if file_path.is_relative_to(upload_root) and file_path.is_file():
        file_path.unlink()

    db.delete(doc)
    db.commit()
