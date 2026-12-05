import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import type { ImprovedResume } from "../ai/resumeAi.js";

const FONT = "Arial";

/** Builds a clean, single-column, ATS-friendly resume document. */
export async function buildResumeDocx(resume: ImprovedResume): Promise<Buffer> {
  const children: Paragraph[] = [];

  if (resume.name) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 40 },
        children: [new TextRun({ text: resume.name, bold: true, size: 44, font: FONT })],
      })
    );
  }

  if (resume.contact) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [new TextRun({ text: resume.contact, size: 21, font: FONT })],
      })
    );
  }

  for (const section of resume.sections) {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 80 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 2 },
        },
        children: [
          new TextRun({ text: section.heading, bold: true, size: 26, font: FONT }),
        ],
      })
    );

    for (const item of section.items) {
      children.push(
        new Paragraph({
          spacing: { after: item.bullet ? 40 : 60 },
          ...(item.bullet ? { bullet: { level: 0 } } : {}),
          children: [
            new TextRun({ text: item.text, bold: item.bold, size: 22, font: FONT }),
          ],
        })
      );
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 800, bottom: 800, left: 1000, right: 1000 } },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
