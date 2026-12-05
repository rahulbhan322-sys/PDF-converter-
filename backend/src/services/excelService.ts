import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { ConversionError, NO_TEXT_MESSAGE } from "../errors.js";
import { groupLines, parsePdf, toSpans } from "./conversionService.js";
import type { Span } from "./conversionService.js";
import type { FileResult } from "./imageService.js";

type Cell = { text: string; x: number; bold: boolean };

const NUMBER_RE = /^[-(]?[$€£₹]?\s?\d[\d,]*(\.\d+)?\)?%?$/;

function splitIntoCells(spans: Span[]): Cell[] {
  const cells: Cell[] = [];

  for (const [i, span] of spans.entries()) {
    const last = cells[cells.length - 1];
    const lastSpan = i > 0 ? spans[i - 1] : undefined;
    const gap = lastSpan ? span.x - (lastSpan.x + lastSpan.width) : Infinity;

    // Spans that sit close together belong to the same cell.
    if (last && lastSpan && gap < span.size * 1.2) {
      last.text += /\s$/.test(last.text) || /^\s/.test(span.text) ? span.text : ` ${span.text}`;
      last.bold = last.bold && span.bold;
    } else {
      cells.push({ text: span.text, x: span.x, bold: span.bold });
    }
  }

  return cells.map((c) => ({ ...c, text: c.text.replace(/\s+/g, " ").trim() }));
}

/** Groups x positions that are within `tolerance` points into one column. */
function columnIndexes(xs: number[], tolerance = 10): number[] {
  const sorted = [...new Set(xs)].sort((a, b) => a - b);
  const centers: number[] = [];

  for (const x of sorted) {
    const last = centers[centers.length - 1];
    if (last === undefined || x - last > tolerance) centers.push(x);
  }
  return centers;
}

function toCellValue(text: string): string | number {
  if (!NUMBER_RE.test(text)) return text;

  const negative = text.startsWith("-") || text.startsWith("(");
  const digits = text.replace(/[^\d.]/g, "");
  const value = Number(digits);
  if (!Number.isFinite(value) || text.endsWith("%")) return text;
  return negative ? -value : value;
}

/**
 * Text is placed in rows and columns by position, so tables in the PDF land
 * in matching spreadsheet cells. Each PDF page becomes one sheet.
 */
export async function convertPdfToExcel(
  inputPath: string,
  outputDirectory: string,
  baseName: string
): Promise<FileResult> {
  const outputDir = path.resolve(outputDirectory);
  fs.mkdirSync(outputDir, { recursive: true });

  const pdf = await parsePdf(inputPath);
  const workbook = new ExcelJS.Workbook();
  let wroteAnything = false;

  for (const [pageIndex, page] of pdf.Pages.entries()) {
    const lines = groupLines(toSpans(page.Texts));
    if (lines.length === 0) continue;

    const rows = lines.map((line) => splitIntoCells(line.spans));
    const columns = columnIndexes(rows.flat().map((c) => c.x));
    const sheet = workbook.addWorksheet(`Page ${pageIndex + 1}`);

    rows.forEach((cells, rowIndex) => {
      for (const cell of cells) {
        if (!cell.text) continue;

        let columnIndex = 0;
        columns.forEach((center, i) => {
          if (Math.abs(cell.x - center) <= 10) columnIndex = i;
        });

        const target = sheet.getCell(rowIndex + 1, columnIndex + 1);
        // A second cell landing in the same spot is appended, not lost.
        target.value = target.value ? `${target.value} ${cell.text}` : toCellValue(cell.text);
        if (cell.bold) target.font = { bold: true };
        wroteAnything = true;
      }
    });

    sheet.columns.forEach((column) => {
      let widest = 8;
      column.eachCell?.({ includeEmpty: false }, (c) => {
        widest = Math.max(widest, Math.min(String(c.value ?? "").length + 2, 60));
      });
      column.width = widest;
    });
  }

  if (!wroteAnything) {
    throw new ConversionError(NO_TEXT_MESSAGE, 422);
  }

  const outputPath = path.join(outputDir, `xlsx-${Date.now()}.xlsx`);
  await workbook.xlsx.writeFile(outputPath);
  return { outputPath, downloadName: `${baseName}.xlsx` };
}
