
import fitz
from docx import Document
from docx.shared import Inches, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH

import sys

# Usage: python pymupdf_to_docx_test.py <input.pdf> <output.docx>
PDF_PATH, OUTPUT_PATH = sys.argv[1], sys.argv[2]

pdf = fitz.open(PDF_PATH)
doc = Document()

# Use A4 pages with consistent margins.
for section in doc.sections:
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    section.top_margin = Inches(0.4)
    section.bottom_margin = Inches(0.4)
    section.left_margin = Inches(0.55)
    section.right_margin = Inches(0.55)

normal_style = doc.styles["Normal"]
normal_style.font.name = "Arial"
normal_style.font.size = Pt(9)
normal_style.paragraph_format.space_after = Pt(2)

for page_number, page in enumerate(pdf):
    blocks = page.get_text("blocks", sort=True)

    for block in blocks:
        x0, y0, x1, y1, text = block[:5]

        if not text.strip():
            continue

        lines = [line.strip() for line in text.splitlines() if line.strip()]
        if not lines:
            continue

        # Keep each extracted text line separate for this initial test.
        for line in lines:
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.space_after = Pt(1)

            run = paragraph.add_run(line)
            run.font.name = "Arial"
            run.font.size = Pt(9)

            # Approximate heading formatting.
            upper = line.strip().upper()
            if upper in {
                "PROFESSIONAL SUMMARY",
                "PROFESSIONAL EXPERIENCE",
                "TECHNICAL SKILLS",
                "EDUCATION",
            }:
                run.bold = True
                run.font.size = Pt(11)

            # Approximate the original text alignment from its position.
            page_width = page.rect.width
            if abs((x0 + x1) / 2 - page_width / 2) < 35:
                paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER

    # Preserve the source PDF's page boundaries in this initial test.
    if page_number < len(pdf) - 1:
        doc.add_page_break()

doc.save(OUTPUT_PATH)
pdf.close()

print("Created:", OUTPUT_PATH)
