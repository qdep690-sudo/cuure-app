from sqlalchemy import Column, DateTime, Integer, String, ForeignKey
from sqlalchemy.orm import relationship
from app.db.database import Base


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    prescription_id = Column(Integer, ForeignKey("prescriptions.id", ondelete="CASCADE"), nullable=False)
    file_name = Column(String, nullable=False)   # e.g. "CBC_report.pdf"
    file_url = Column(String, nullable=False)    # URL to the stored PDF
    storage_key = Column(String, nullable=False, default="")
    scan_status = Column(String, nullable=False, default="pending", index=True)
    scan_started_at = Column(DateTime, nullable=True)
    scanned_at = Column(DateTime, nullable=True)
    scan_result = Column(String, nullable=False, default="")
    scanner_version = Column(String, nullable=False, default="")
    encrypted_at_rest = Column(Integer, nullable=False, default=0)

    prescription = relationship("Prescription", backref="documents")