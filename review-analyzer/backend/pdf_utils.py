import io

import pdfplumber

MAX_PDF_BYTES = 10 * 1024 * 1024  # 10 MB


class PDFError(ValueError):
    """Raised when an uploaded PDF cannot be read or contains no extractable text."""


def extract_text_from_pdf(file_bytes: bytes) -> str:
    """Extract readable text from a PDF byte payload using pdfplumber."""
    if not file_bytes:
        raise PDFError("Uploaded PDF file is empty.")

    if len(file_bytes) > MAX_PDF_BYTES:
        raise PDFError("PDF file is too large. Maximum allowed size is 10 MB.")

    # Reject non-PDF files that were merely renamed to .pdf before invoking pdfplumber.
    if not file_bytes.lstrip().startswith(b"%PDF-"):
        raise PDFError("Invalid PDF file. Please upload a real PDF document.")

    try:
        with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
            pages = [(page.extract_text() or "").strip() for page in pdf.pages]
    except Exception as exc:
        raise PDFError(
            "Could not read PDF file. It may be corrupted or password-protected."
        ) from exc

    text = "\n\n".join(page_text for page_text in pages if page_text)
    if not text:
        raise PDFError(
            "No readable text found in PDF. Scanned or image-only PDFs are not supported."
        )

    return text
