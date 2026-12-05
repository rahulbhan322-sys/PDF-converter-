
import pymupdf
from docx import Document
from docx.shared import Inches
from docx.enum.text import WD_BREAK
from io import BytesIO

import sys

# Usage: python pdf_visual_to_word.py <input.pdf> <output.docx>
PDF_PATH, OUTPUT_PATH = sys.argv[1], sys.argv[2]

pdf = pymupdf.open(PDF_PATH)
doc = Document()

for index, page in enumerate(pdf):
    width = Inches(page.rect.width / 72)
    height = Inches(page.rect.height / 72)

    # Set the section dimensions to match this PDF page.
    section = doc.sections[0]
    section.page_width = width
    section.page_height = height
    section.top_margin = Inches(0)
    section.bottom_margin = Inches(0)
    section.left_margin = Inches(0)
    section.right_margin = Inches(0)

    # Create a paragraph for the page image.
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.space_before = Inches(0)
    paragraph.paragraph_format.space_after = Inches(0)
    paragraph.paragraph_format.line_spacing = 1

    pix = page.get_pixmap(
        matrix=pymupdf.Matrix(2, 2),
        alpha=False
    )

    paragraph.add_run().add_picture(
        BytesIO(pix.tobytes("png")),
        width=width,
        height=height
    )

    if index < len(pdf) - 1:
        paragraph.add_run().add_break(WD_BREAK.PAGE)

doc.save(OUTPUT_PATH)
pdf.close()

print("Created:", OUTPUT_PATH)
