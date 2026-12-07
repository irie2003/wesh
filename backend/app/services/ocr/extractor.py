from dataclasses import dataclass
import io
from pathlib import Path

import fitz
from PIL import Image
import pytesseract

from app.core.config import settings

if settings.tesseract_cmd:
    pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".bmp"}
TEXT_EXTENSIONS = {".txt", ".md", ".csv", ".json"}
MIN_NATIVE_TEXT_CHARS = 30


@dataclass
class ExtractionResult:
    text: str
    page_count: int
    ocr_used: bool
    method: str


class DocumentExtractionService:
    """Extrait le texte des PDF natifs (PyMuPDF) et documents scannés (Tesseract OCR)."""

    def _run_tesseract(self, image: Image.Image) -> str:
        try:
            return pytesseract.image_to_string(image, lang="fra+eng").strip()
        except pytesseract.TesseractError:
            try:
                return pytesseract.image_to_string(image, lang="fra").strip()
            except pytesseract.TesseractError:
                return pytesseract.image_to_string(image).strip()

    def extract_from_bytes(self, content: bytes, filename: str) -> ExtractionResult:
        ext = Path(filename).suffix.lower()

        if ext in TEXT_EXTENSIONS:
            text = content.decode("utf-8", errors="replace").strip()
            return ExtractionResult(text=text, page_count=1, ocr_used=False, method="plain_text")

        if ext in IMAGE_EXTENSIONS:
            image = Image.open(io.BytesIO(content))
            text = self._run_tesseract(image)
            return ExtractionResult(text=text, page_count=1, ocr_used=True, method="tesseract_ocr")

        if ext == ".pdf":
            return self._extract_pdf(content)

        raise ValueError(
            f"Format de fichier non pris en charge ({ext or 'inconnu'}). Formats acceptés : PDF, images, TXT."
        )

    def _extract_pdf(self, content: bytes) -> ExtractionResult:
        doc = fitz.open(stream=content, filetype="pdf")
        pages_text: list[str] = []
        ocr_used = False

        try:
            for index, page in enumerate(doc, start=1):
                native_text = page.get_text("text").strip()
                if len(native_text) >= MIN_NATIVE_TEXT_CHARS:
                    pages_text.append(f"--- Page {index} ---\n{native_text}")
                    continue

                # Page probablement scannée : rendu image puis OCR Tesseract
                pix = page.get_pixmap(dpi=200)
                img = Image.open(io.BytesIO(pix.tobytes("png")))
                ocr_text = self._run_tesseract(img)
                if ocr_text:
                    ocr_used = True
                    pages_text.append(f"--- Page {index} (OCR) ---\n{ocr_text}")
                elif native_text:
                    pages_text.append(f"--- Page {index} ---\n{native_text}")

            method = "pymupdf+tesseract_ocr" if ocr_used else "pymupdf"
            return ExtractionResult(
                text="\n\n".join(pages_text).strip(),
                page_count=len(doc),
                ocr_used=ocr_used,
                method=method,
            )
        finally:
            doc.close()

    def extract_text(self, file_path: str) -> str:
        path = Path(file_path)
        result = self.extract_from_bytes(path.read_bytes(), path.name)
        return result.text
