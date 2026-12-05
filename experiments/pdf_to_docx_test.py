
import os
import sys
import pymupdf

from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_BREAK


def convert_pdf_to_docx(pdf_path, output_path):
    pdf = pymupdf.open(pdf_path)
    doc = Document()

    section = doc.sections[0]
    section.top_margin = Inches(0.55)
    section.bottom_margin = Inches(0.55)
    section.left_margin = Inches(0.65)
    section.right_margin = Inches(0.65)

    for page_index, page in enumerate(pdf):
        if page_index > 0:
            p = doc.add_paragraph()
            p.add_run().add_break(WD_BREAK.PAGE)

        blocks = [
            b for b in page.get_text("dict")["blocks"]
            if "lines" in b
        ]
        blocks.sort(key=lambda b: (round(b["bbox"][1], 1), b["bbox"][0]))

        for block in blocks:
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.space_after = Pt(3)
            paragraph.paragraph_format.line_spacing = 1.0

            # A block may contain several lines and differently styled spans.
            for line_index, line in enumerate(block["lines"]):
                spans = [s for s in line["spans"] if s["text"]]

                for span_index, span in enumerate(spans):
                    text = span["text"]

                    # Preserve a space when adjacent spans are separated
                    # visually in the original PDF.
                    if span_index > 0:
                        previous = spans[span_index - 1]
                        gap = span["bbox"][0] - previous["bbox"][2]
                        if gap > 1.5 and not text.startswith(" "):
                            paragraph.add_run(" ")

                    run = paragraph.add_run(text)
                    run.font.size = Pt(max(7, min(span["size"], 18)))

                    font_name = span.get("font", "")
                    flags = span.get("flags", 0)
                    run.bold = "Bold" in font_name or bool(flags & 16)
                    run.italic = "Italic" in font_name or bool(flags & 2)

                # Keep separate PDF lines in the same Word paragraph.
                if line_index < len(block["lines"]) - 1:
                    paragraph.add_run().add_break()

            block_text = "".join(
                span["text"]
                for line in block["lines"]
                for span in line["spans"]
            ).strip()

            if block_text.isupper() and len(block_text) < 55:
                paragraph.paragraph_format.space_before = Pt(5)
                paragraph.paragraph_format.space_after = Pt(4)
                paragraph.paragraph_format.keep_with_next = True

    doc.save(output_path)
    pdf.close()
    print(f"Created: {output_path}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print('Usage: python pdf_to_docx_test.py "input.pdf" "output.docx"')
        sys.exit(1)

    source = os.path.abspath(sys.argv[1])
    target = os.path.abspath(sys.argv[2])

    if not os.path.isfile(source):
        print(f"PDF not found: {source}")
        sys.exit(1)

    convert_pdf_to_docx(source, target)
