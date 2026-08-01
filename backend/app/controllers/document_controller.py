from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.db.database import get_db
from app.schemas.document import DocumentCreate, DocumentResponse, DocumentBulkCreate
from app.services import document_service

router = APIRouter(prefix="/documents", tags=["Documents"])
logger = get_logger("documents")


@router.get("/prescription/{prescription_id}", response_model=list[DocumentResponse])
def list_by_prescription(prescription_id: int, db: Session = Depends(get_db)):
    logger.info("Listing documents for prescription=%s", prescription_id)
    rows = document_service.get_documents_by_prescription(db, prescription_id)
    logger.info("Returning %s documents", len(rows))
    return rows


@router.post("/", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
def create_document(data: DocumentCreate, db: Session = Depends(get_db)):
    logger.info("Create document prescription=%s file=%s", data.prescription_id, data.file_name)
    doc = document_service.create_document(db, data)
    logger.info("Document created id=%s", doc.id)
    return doc


@router.post("/bulk", response_model=list[DocumentResponse], status_code=status.HTTP_201_CREATED)
def create_documents_bulk(data: DocumentBulkCreate, db: Session = Depends(get_db)):
    logger.info(
        "Bulk create documents prescription=%s count=%s",
        data.prescription_id,
        len(data.documents),
    )
    docs = document_service.create_documents_bulk(db, data)
    logger.info("Bulk created %s documents", len(docs))
    return docs


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document_id: int, db: Session = Depends(get_db)):
    logger.info("Delete document id=%s", document_id)
    deleted = document_service.delete_document(db, document_id)
    if not deleted:
        logger.warning("Document not found: %s", document_id)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    logger.info("Document deleted id=%s", document_id)
