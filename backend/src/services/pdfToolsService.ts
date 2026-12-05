import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { ConversionError } from "../errors.js";

function ensureDir(dir: string): string {
  const resolved = path.resolve(dir);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

export async function mergePdfs(
  inputPaths: string[],
  outputDirectory: string
): Promise<string> {
  if (inputPaths.length < 2) {
    throw new ConversionError("Add at least two PDFs to merge.", 400);
  }

  const outputDir = ensureDir(outputDirectory);
  const merged = await PDFDocument.create();

  for (const inputPath of inputPaths) {
    let source: PDFDocument;
    try {
      source = await PDFDocument.load(fs.readFileSync(inputPath));
    } catch {
      throw new ConversionError(
        "One of the files could not be read. Make sure every file is a valid PDF.",
        422
      );
    }
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }

  const outputPath = path.join(outputDir, `merged-${Date.now()}.pdf`);
  fs.writeFileSync(outputPath, await merged.save());
  return outputPath;
}

export type CompressLevel = "recommended" | "strong";

const LEVELS: Record<CompressLevel, { maxDimension: number; quality: number }> = {
  recommended: { maxDimension: 1800, quality: 70 },
  strong: { maxDimension: 1200, quality: 45 },
};

const MIN_IMAGE_BYTES = 20 * 1024;

export function parseCompressLevel(value: unknown): CompressLevel {
  return value === "strong" ? "strong" : "recommended";
}

/**
 * Re-encodes the large JPEG images inside the PDF at lower quality and size,
 * drops metadata, and re-saves with object streams. Text stays text. A
 * replacement image is only used when it is clearly smaller. If the result is
 * not smaller overall, the original bytes are returned unchanged.
 */
export async function compressPdf(
  inputPath: string,
  outputDirectory: string,
  level: CompressLevel = "recommended"
): Promise<{
  outputPath: string;
  originalSize: number;
  newSize: number;
  imagesShrunk: number;
}> {
  const outputDir = ensureDir(outputDirectory);
  const original = fs.readFileSync(inputPath);
  const { maxDimension, quality } = LEVELS[level];

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(original, { updateMetadata: false });
  } catch {
    throw new ConversionError("This PDF could not be read. It may be damaged.", 422);
  }

  let imagesShrunk = 0;
  const context = doc.context;

  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;

    const dict = object.dict;
    if (dict.get(PDFName.of("Subtype")) !== PDFName.of("Image")) continue;
    if (dict.get(PDFName.of("Filter")) !== PDFName.of("DCTDecode")) continue;
    // Skip images that need special handling to render correctly.
    if (dict.has(PDFName.of("Mask")) || dict.has(PDFName.of("Decode"))) continue;
    if (dict.get(PDFName.of("ImageMask"))?.toString() === "true") continue;

    const colorSpace = dict.get(PDFName.of("ColorSpace"));
    if (
      colorSpace !== PDFName.of("DeviceRGB") &&
      colorSpace !== PDFName.of("DeviceGray")
    ) {
      continue;
    }

    const bytes = object.contents;
    if (bytes.length < MIN_IMAGE_BYTES) continue;

    try {
      const image = await loadImage(Buffer.from(bytes));
      const ratio = Math.min(1, maxDimension / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * ratio));
      const height = Math.max(1, Math.round(image.height * ratio));

      const canvas = createCanvas(width, height);
      canvas.getContext("2d").drawImage(image, 0, 0, width, height);
      const smaller = canvas.toBuffer("image/jpeg", quality);

      if (smaller.length > bytes.length * 0.85) continue;

      const newDict = context.obj({
        Type: "XObject",
        Subtype: "Image",
        Width: width,
        Height: height,
        ColorSpace: "DeviceRGB",
        BitsPerComponent: 8,
        Filter: "DCTDecode",
      });

      const softMask = dict.get(PDFName.of("SMask"));
      if (softMask) newDict.set(PDFName.of("SMask"), softMask);

      context.assign(ref, PDFRawStream.of(newDict, smaller));
      imagesShrunk++;
    } catch {
      // Leave any image we cannot decode exactly as it was.
    }
  }

  doc.setTitle("");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setProducer("");
  doc.setCreator("");

  let saved: Uint8Array;
  try {
    saved = await doc.save({ useObjectStreams: true });
  } catch {
    // pdf-lib opens some damaged files but cannot write them back out.
    throw new ConversionError("This PDF could not be read. It may be damaged.", 422);
  }
  const best = saved.length < original.length ? saved : original;

  const outputPath = path.join(outputDir, `compressed-${Date.now()}.pdf`);
  fs.writeFileSync(outputPath, best);

  return {
    outputPath,
    originalSize: original.length,
    newSize: best.length,
    imagesShrunk: best === original ? 0 : imagesShrunk,
  };
}
