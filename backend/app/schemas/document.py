from pydantic import BaseModel, Field, field_validator
from pathlib import Path


class DocumentBase(BaseModel):
    prescription_id: int
    file_name: str = Field(min_length=1, max_length=255)
    file_url: str = Field(min_length=1, max_length=2000)

    @field_validator("file_name")
    @classmethod
    def validate_file_name(cls, value: str) -> str:
        suffix = Path(value).suffix.lower()
        if suffix not in {".pdf", ".png", ".jpg", ".jpeg"}:
            raise ValueError("Medical documents must be PDF, PNG, JPG, or JPEG files")
        if Path(value).name != value:
            raise ValueError("Invalid document file name")
        return value

    @field_validator("file_url")
    @classmethod
    def validate_private_url(cls, value: str) -> str:
        normalized = value.strip()
        if normalized.startswith(("http://", "https://", "/uploads/")):
            raise ValueError("Medical documents must use private authenticated storage")
        if not normalized.startswith(("private://", "s3://")):
            raise ValueError("Medical document storage reference is invalid")
        return normalized


class DocumentCreate(DocumentBase):
    pass


class DocumentItem(BaseModel):
    """Single document item inside a bulk request."""
    file_name: str
    file_url: str


class DocumentBulkCreate(BaseModel):
    """Attach multiple documents to one prescription at once."""
    prescription_id: int
    documents: list[DocumentItem]


class DocumentResponse(BaseModel):
    id: int
    prescription_id: int
    file_name: str
    file_url: str

    class Config:
        from_attributes = True