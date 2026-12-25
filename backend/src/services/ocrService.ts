import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import { createWorker, PSM } from "tesseract.js";
import { ConversionError } from "../errors.js";
import { renderPdfPages } from "./pdfRender.js";

// Reading a scan is slow and uses a lot of memory on a small server, so it is
// limited to a few pages, one file at a time, and a time limit.
export const MAX_OCR_PAGES = 5;
export const OCR_TIMEOUT_MS = 80_000;

// 2.8 x 72 dpi is about 200 dpi, which Tesseract reads well.
const OCR_RENDER_SCALE = 2.8;

const require = createRequire(import.meta.url);

function languageDataPath(): string {
  const packageJson = require.resolve("@tesseract.js-data/eng/package.json");
  return path.join(path.dirname(packageJson), "4.0.0_best_int");
}

let ocrQueue: Promise<unknown> = Promise.resolve();

/**
 * Reads the text of a scanned (picture-only) PDF. Returns one string per page.
 * Runs one file at a time so two scans cannot add up to too much memory.
 */
export function ocrPdfPages(filePath: string): Promise<string[]> {
  const run = () => ocrNow(path.resolve(filePath));
  const next = ocrQueue.then(run, run);
  ocrQueue = next.catch(() => {});
  return next;
}

async function ocrNow(filePath: string): Promise<string[]> {
  const pages = await renderPdfPages(filePath, {
    scale: OCR_RENDER_SCALE,
    quality: 85,
    maxPages: MAX_OCR_PAGES,
  });

  const worker = await createWorker("eng", 1, {
    langPath: languageDataPath(),
    gzip: true,
    cacheMethod: "none",
  });

  let timer: NodeJS.Timeout | undefined;
  try {
    // Automatic layout copes with headings and columns. The library default
    // (a single block) dropped a large name line in testing.
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: "1",
    });

    const read = async () => {
      const texts: string[] = [];
      for (const page of pages) {
        const { data } = await worker.recognize(page.image);
        texts.push(cleanOcrText(data.text));
      }
      return texts;
    };

    const tooSlow = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new ConversionError(
              "Reading this scanned PDF took too long. Try a clearer scan or fewer pages.",
              504
            )
          ),
        OCR_TIMEOUT_MS
      );
    });

    return await Promise.race([read(), tooSlow]);
  } finally {
    if (timer) clearTimeout(timer);
    await worker.terminate().catch(() => {});
  }
}

/** Trims lines and drops lines that are only stray marks. */
export function cleanOcrText(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line, index, all) => {
      if (line === "") return index > 0 && all[index - 1] !== ""; // keep single blank lines
      return /[\p{L}\p{N}]/u.test(line); // needs at least one letter or digit
    })
    .join("\n")
    .trim();
}

/** All pages as one text, for the resume check. */
export async function ocrPdfText(filePath: string): Promise<string> {
  const pages = await ocrPdfPages(filePath);
  return pages.join("\n\n").trim();
}

const BULLET_START = /^[-*•·▪●○◦–]\s+/;

/** A simple Word file from OCR text: one paragraph per line, bullets kept as bullets. */
export async function ocrTextToDocx(
  text: string,
  outputDirectory: string,
  baseName: string
): Promise<string> {
  const paragraphs: Paragraph[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      paragraphs.push(new Paragraph({ spacing: { after: 60 } }));
      continue;
    }
    const isBullet = BULLET_START.test(line);
    const content = isBullet ? line.replace(BULLET_START, "") : line;
    paragraphs.push(
      new Paragraph({
        children: [new TextRun({ text: content, size: 22 })],
        alignment: AlignmentType.LEFT,
        spacing: { after: 80 },
        ...(isBullet ? { bullet: { level: 0 } } : {}),
      })
    );
  }

  const document = new Document({
    sections: [{ properties: { page: { margin: { top: 800, bottom: 800, left: 1100, right: 1100 } } }, children: paragraphs }],
  });

  const outputDir = path.resolve(outputDirectory);
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `${baseName}.docx`);
  fs.writeFileSync(outputPath, await Packer.toBuffer(document));
  return outputPath;
}
