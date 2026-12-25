import fs from "fs";
import path from "path";
import PDFParser from "pdf2json";
import { PDFDocument } from "pdf-lib";
import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  Tab,
  TextRun,
} from "docx";

import { ConversionError, NO_TEXT_MESSAGE, OCR_FAILED_MESSAGE } from "../errors.js";
import { ocrPdfText, ocrTextToDocx } from "./ocrService.js";
import { runWordWorker } from "./wordWorkerClient.js";

// pdf2json reports positions in "page units"; one unit is 16 PDF points.
const UNIT_TO_PT = 16;

export type RawRun = { T: string; TS?: number[] };

export type RawText = {
  x: number;
  y: number;
  w: number;
  R: RawRun[];
};

export type RawPage = {
  Width: number;
  Height: number;
  Texts: RawText[];
};

export type ParsedPdf = {
  Pages: RawPage[];
};

export type Span = {
  text: string;
  x: number; // points
  width: number; // points
  size: number;
  bold: boolean;
  italic: boolean;
};

export type Line = {
  y: number; // page units
  spans: Span[];
  size: number;
  allBold: boolean;
  minX: number; // points
  maxX: number; // points
};

type Block = {
  text: Span[];
  size: number;
  allBold: boolean;
  bullet: boolean;
  centered: boolean;
  heading: boolean;
  lastY: number;
  lastText: string;
  spaceAfter: number; // twips
};

export function parsePdf(filePath: string): Promise<ParsedPdf> {
  return new Promise((resolve, reject) => {
    const parser = new PDFParser();
    parser.on("pdfParser_dataReady", (data: ParsedPdf) => resolve(data));
    parser.on("pdfParser_dataError", () =>
      reject(
        new ConversionError("This PDF could not be read. It may be damaged.", 422)
      )
    );
    parser.loadPDF(filePath);
  });
}

/** Plain text of the whole PDF, one line per visual line, for AI analysis. */
export async function extractPdfText(filePath: string): Promise<string> {
  const pdf = await parsePdf(path.resolve(filePath));
  const out: string[] = [];

  for (const page of pdf.Pages) {
    for (const line of groupLines(toSpans(page.Texts))) {
      let text = "";
      let prevEnd = 0;
      for (const [i, span] of line.spans.entries()) {
        const gap = span.x - prevEnd;
        const needsSpace =
          i > 0 && gap > span.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(span.text);
        text += (needsSpace ? " " : "") + span.text;
        prevEnd = span.x + span.width;
      }
      const clean = text.replace(/\s+/g, " ").trim();
      if (clean) out.push(clean);
    }
  }

  return out.join("\n");
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function toSpans(texts: RawText[]): Array<Span & { y: number }> {
  const spans: Array<Span & { y: number }> = [];

  for (const item of texts) {
    const run = item.R[0];
    const text = item.R.map((r) => decode(r.T)).join("");
    if (!run || text.trim().length === 0) continue;

    const style = run.TS ?? [];
    spans.push({
      text,
      x: item.x * UNIT_TO_PT,
      y: item.y,
      width: item.w,
      size: style[1] && style[1] > 0 ? style[1] : 11,
      bold: style[2] === 1,
      italic: style[3] === 1,
    });
  }

  return spans;
}

export function groupLines(spans: Array<Span & { y: number }>): Line[] {
  const sorted = [...spans].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Line[] = [];

  for (const span of sorted) {
    // Spans on the same visual line can differ slightly in y (bold, sizes).
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - span.y) < 0.25) {
      last.spans.push(span);
    } else {
      lines.push({
        y: span.y,
        spans: [span],
        size: 0,
        allBold: false,
        minX: 0,
        maxX: 0,
      });
    }
  }

  for (const line of lines) {
    line.spans.sort((a, b) => a.x - b.x);
    line.size = Math.max(...line.spans.map((s) => s.size));
    line.allBold = line.spans.every((s) => s.bold);
    line.minX = line.spans[0]?.x ?? 0;
    const lastSpan = line.spans[line.spans.length - 1];
    line.maxX = lastSpan ? lastSpan.x + lastSpan.width : 0;
  }

  return lines;
}

const BULLET_RE = /^\s*[•●▪◦‣·\-–]\s+/;

function lineText(line: Line): string {
  return line.spans.map((s) => s.text).join("");
}

function buildBlocks(
  lines: Line[],
  pageWidthPt: number,
  bodySize: number
): Block[] {
  const blocks: Block[] = [];
  let current: Block | null = null;
  // Left edge of the text on this page; centered lines sit well right of it.
  const leftEdge = Math.min(...lines.map((l) => l.minX));

  // Typical spacing between lines of a wrapped paragraph on this page: the
  // smallest plausible baseline gap. Larger gaps mean a new paragraph.
  let lineSpacing = Infinity;
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1]!;
    const b = lines[i]!;
    const gap = (b.y - a.y) * UNIT_TO_PT;
    if (gap >= b.size * 0.9 && gap <= b.size * 2.5) {
      lineSpacing = Math.min(lineSpacing, gap);
    }
  }
  if (!Number.isFinite(lineSpacing)) {
    lineSpacing = (lines[0]?.size ?? 11) * 1.3;
  }

  for (const line of lines) {
    const text = lineText(line);
    const bullet = BULLET_RE.test(text);
    const isHeading = line.size >= bodySize * 1.15;
    // "Label:" in bold at the start of a line begins a new entry.
    const first = line.spans[0];
    const startsWithLabel =
      !!first && first.bold && /^\s*[^:]{1,40}:\s*$/.test(first.text);

    const center = (line.minX + line.maxX) / 2;
    const centered =
      !bullet &&
      line.minX > leftEdge + 20 &&
      Math.abs(center - pageWidthPt / 2) < pageWidthPt * 0.03 &&
      line.maxX - line.minX < pageWidthPt * 0.8;

    let canContinue = false;
    // Short last lines of a wrapped paragraph can sit near page center, so
    // "centered" is not a reason to start a new block here.
    if (
      current &&
      !bullet &&
      !isHeading &&
      !startsWithLabel &&
      !current.centered
    ) {
      const gapPt = (line.y - current.lastY) * UNIT_TO_PT;
      const sameSize = Math.abs(line.size - current.size) < 0.6;
      canContinue =
        sameSize &&
        !current.allBold &&
        !line.allBold &&
        gapPt > 0 &&
        gapPt < lineSpacing * 1.3;
    }

    if (canContinue && current) {
      // A short line ending in a comma ("Sincerely,", "Dear Sam,") stands alone.
      canContinue = !(
        current.lastText.trim().endsWith(",") &&
        current.lastText.trim().length < 30
      );
    }

    if (canContinue && current) {
      current.text.push({ ...line.spans[0]!, text: " ", x: 0, width: 0 });
      current.text.push(...line.spans);
      current.lastY = line.y;
      current.lastText = text;
      continue;
    }

    // Space after the previous block mirrors the gap the PDF had.
    if (current) {
      const gapPt = (line.y - current.lastY) * UNIT_TO_PT;
      current.spaceAfter = Math.round(
        // Word's own line height is ~1.15x the font size, so subtract that.
        Math.min(Math.max(gapPt - current.size * 1.15, 2), 24) * 20
      );
    }

    current = {
      text: [...line.spans],
      size: line.size,
      allBold: line.allBold,
      bullet,
      centered,
      heading: isHeading,
      lastY: line.y,
      lastText: text,
      spaceAfter: 80,
    };
    blocks.push(current);
  }

  return blocks;
}

function toParagraph(block: Block): Paragraph {
  const children: TextRun[] = [];
  let prev: Span | null = null;
  let stripped = false;
  let pending: {
    text: string;
    tab: boolean;
    bold: boolean;
    italic: boolean;
    size: number;
  } | null = null;

  const flush = () => {
    if (!pending) return;
    children.push(
      new TextRun({
        children: pending.tab ? [new Tab(), pending.text] : [pending.text],
        bold: pending.bold,
        italics: pending.italic,
        size: Math.round(pending.size * 2),
        font: "Arial",
      })
    );
    pending = null;
  };

  for (const span of block.text) {
    let text = span.text;

    if (block.bullet && !stripped) {
      text = text.replace(BULLET_RE, "");
      stripped = true;
    }

    if (text.length === 0) continue;

    // Large horizontal gap on the same line: keep it as a tab stop.
    const gapPt = prev && span.x > 0 ? span.x - (prev.x + prev.width) : 0;
    const needsTab = prev !== null && span.x > 0 && gapPt > 24;
    const needsSpace =
      prev !== null &&
      span.x > 0 &&
      !needsTab &&
      gapPt > span.size * 0.15 &&
      !/\s$/.test(prev.text) &&
      !/^\s/.test(text);

    const runText = needsSpace ? ` ${text}` : text;

    // Many PDFs store every word as its own item. Joining neighbours that share
    // a style keeps the Word file (and the memory used to build it) small.
    if (
      pending &&
      !needsTab &&
      pending.bold === span.bold &&
      pending.italic === span.italic &&
      pending.size === span.size
    ) {
      pending.text += runText;
    } else {
      flush();
      pending = {
        text: needsTab ? runText.trimStart() : runText,
        tab: needsTab,
        bold: span.bold,
        italic: span.italic,
        size: span.size,
      };
    }

    if (span.width > 0) prev = span;
  }
  flush();

  const isHeading = block.heading;

  return new Paragraph({
    children,
    alignment: block.centered ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: {
      before: isHeading && !block.centered ? 160 : 0,
      after: block.spaceAfter,
    },
    ...(block.bullet
      ? { bullet: { level: 0 } }
      : {}),
  });
}

// A long, text-heavy PDF can need hundreds of MB to read and rebuild. Past this
// size the whole server could run out of memory and restart for everyone.
export const MAX_WORD_PAGES = 80;

// Run one conversion at a time so two big files cannot add up to too much memory.
let wordQueue: Promise<unknown> = Promise.resolve();

export function convertPdfToWord(
  inputPdfPath: string,
  outputDirectory: string
): Promise<string> {
  // The work happens in a worker with its own memory cap, so a PDF that is too
  // heavy only stops that worker instead of crashing the whole server.
  const run = async () => {
    try {
      return await runWordWorker(inputPdfPath, outputDirectory);
    } catch (error) {
      // A picture-only PDF has no text to convert: read it with OCR instead.
      if (error instanceof ConversionError && error.message === NO_TEXT_MESSAGE) {
        return convertScanToWord(inputPdfPath, outputDirectory);
      }
      throw error;
    }
  };
  const next = wordQueue.then(run, run);
  wordQueue = next.catch(() => {});
  return next;
}

/** Scanned PDF to Word: reads the pages with OCR and writes the text as paragraphs. */
async function convertScanToWord(inputPdfPath: string, outputDirectory: string): Promise<string> {
  const text = await ocrPdfText(inputPdfPath);
  if (text.replace(/\s/g, "").length < 20) throw new ConversionError(OCR_FAILED_MESSAGE, 422);
  const baseName = path.basename(inputPdfPath, path.extname(inputPdfPath));
  return ocrTextToDocx(text, outputDirectory, baseName);
}

/** Does the conversion in this thread. Used by the worker, and by tests. */
export async function convertPdfToWordInProcess(
  inputPdfPath: string,
  outputDirectory: string
): Promise<string> {
  const inputPath = path.resolve(inputPdfPath);
  const outputDir = path.resolve(outputDirectory);

  fs.mkdirSync(outputDir, { recursive: true });

  let pageCount = 0;
  try {
    pageCount = (await PDFDocument.load(fs.readFileSync(inputPath), { updateMetadata: false })).getPageCount();
  } catch {
    // Unreadable files are reported by the parser below.
  }
  if (pageCount > MAX_WORD_PAGES) {
    throw new ConversionError(
      `This PDF has ${pageCount} pages. PDF to Word handles up to ${MAX_WORD_PAGES} pages at a time. Split the PDF into parts and convert each one.`,
      413
    );
  }

  const pdfData = await parsePdf(inputPath);
  const paragraphs: Paragraph[] = [];

  const firstPage = pdfData.Pages[0];
  const pageWidthPt = (firstPage?.Width ?? 37.2) * UNIT_TO_PT;
  const pageHeightPt = (firstPage?.Height ?? 52.6) * UNIT_TO_PT;

  let minLeftPt = pageWidthPt;

  // Body text size = the font size carrying the most characters.
  const charsBySize = new Map<number, number>();
  for (const page of pdfData.Pages) {
    for (const s of toSpans(page.Texts)) {
      charsBySize.set(s.size, (charsBySize.get(s.size) ?? 0) + s.text.length);
    }
  }
  let bodySize = 11;
  let bestCount = 0;
  for (const [size, count] of charsBySize) {
    if (count > bestCount) {
      bestCount = count;
      bodySize = size;
    }
  }

  for (const page of pdfData.Pages) {
    const spans = toSpans(page.Texts);
    for (const s of spans) minLeftPt = Math.min(minLeftPt, s.x);

    const lines = groupLines(spans);
    const blocks = buildBlocks(lines, page.Width * UNIT_TO_PT, bodySize);

    for (const block of blocks) {
      paragraphs.push(toParagraph(block));
    }

    // Done with this page's raw text: let it be freed before the next page.
    page.Texts = [];
  }

  if (paragraphs.length === 0) {
    throw new ConversionError(NO_TEXT_MESSAGE, 422);
  }

  // Match the PDF's page size and left margin (clamped to a sane range).
  const marginTwips = Math.round(
    Math.min(Math.max(minLeftPt, 28), 90) * 20
  );

  const document = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: Math.round(pageWidthPt * 20),
              height: Math.round(pageHeightPt * 20),
            },
            margin: {
              top: 800,
              bottom: 800,
              left: marginTwips,
              right: marginTwips,
            },
          },
        },
        children: paragraphs,
      },
    ],
  });

  const fileName = path.basename(inputPath, path.extname(inputPath));
  const outputPath = path.join(outputDir, `${fileName}.docx`);

  const buffer = await Packer.toBuffer(document);
  fs.writeFileSync(outputPath, buffer);

  return outputPath;
}
