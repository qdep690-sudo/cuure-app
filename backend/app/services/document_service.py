from sqlalchemy.orm import Session

from app.core.logging_config import get_logger
from app.models.document import Document
from app.schemas.document import DocumentCreate, DocumentBulkCreate

logger = get_logger("document_service")


def get_documents_by_prescription(db: Session, prescription_id: int) -> list[Document]:
    logger.info("service: get_documents prescription=%s", prescription_id)
    rows = db.query(Document).filter(Document.prescription_id == prescription_id).all()
    logger.info("service: loaded %s documents", len(rows))
    return rows


def create_document(db: Session, data: DocumentCreate) -> Document:
    logger.info(
        "service: create_document prescription=%s file=%s",
        data.prescription_id,
        data.file_name,
    )
    doc = Document(**data.model_dump())
    db.add(doc)
    db.commit()
    db.refresh(doc)
    logger.info("service: document created id=%s", doc.id)
    return doc


def create_documents_bulk(db: Session, data: DocumentBulkCreate) -> list[Document]:
    logger.info(
        "service: bulk_create_documents prescription=%s count=%s",
        data.prescription_id,
        len(data.documents),
    )
    docs = [
        Document(
            prescription_id=data.prescription_id,
            file_name=item.file_name,
            file_url=item.file_url,
        )
        for item in data.documents
    ]
    db.add_all(docs)
    db.commit()
    for doc in docs:
        db.refresh(doc)
    logger.info("service: bulk created %s documents", len(docs))
    return docs


def delete_document(db: Session, document_id: int) -> bool:
    logger.info("service: delete_document id=%s", document_id)
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        logger.warning("service: document not found id=%s", document_id)
        return False
    db.delete(doc)
    db.commit()
    logger.info("service: document deleted id=%s", document_id)
    return True
