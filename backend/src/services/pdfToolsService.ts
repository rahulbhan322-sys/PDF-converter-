import fs from "fs";
import path from "path";
import { PDFDocument } from "pdf-lib";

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
    throw new Error("At least two PDFs are required to merge.");
  }

  const outputDir = ensureDir(outputDirectory);
  const merged = await PDFDocument.create();

  for (const inputPath of inputPaths) {
    const bytes = fs.readFileSync(inputPath);
    const source = await PDFDocument.load(bytes);
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }

  const outputPath = path.join(outputDir, `merged-${Date.now()}.pdf`);
  fs.writeFileSync(outputPath, await merged.save());
  return outputPath;
}

/**
 * Lossless-ish compression: re-saves the PDF with object streams and drops
 * unused objects/metadata. pdf-lib cannot recompress embedded images, so
 * image-heavy PDFs may not shrink much. If the result is not smaller than the
 * original, the original bytes are returned unchanged.
 */
export async function compressPdf(
  inputPath: string,
  outputDirectory: string
): Promise<{ outputPath: string; originalSize: number; newSize: number }> {
  const outputDir = ensureDir(outputDirectory);
  const original = fs.readFileSync(inputPath);

  const doc = await PDFDocument.load(original, { updateMetadata: false });
  doc.setTitle("");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setProducer("");
  doc.setCreator("");

  const saved = await doc.save({ useObjectStreams: true });
  const best = saved.length < original.length ? saved : original;

  const baseName = path.basename(inputPath, path.extname(inputPath));
  const outputPath = path.join(outputDir, `${baseName}-compressed-${Date.now()}.pdf`);
  fs.writeFileSync(outputPath, best);

  return {
    outputPath,
    originalSize: original.length,
    newSize: best.length,
  };
}
