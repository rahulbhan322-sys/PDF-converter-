
from docx import Document

import sys

# Usage: python inspect_docx.py <input.docx> <output.docx>
source, output = sys.argv[1], sys.argv[2]

doc = Document(source)

if len(doc.sections) >= 2:
    doc.sections[1].bottom_margin = doc.sections[0].bottom_margin

doc.save(output)

print("Created:", output)
print("Original file unchanged.")
