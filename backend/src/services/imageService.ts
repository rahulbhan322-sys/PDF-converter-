import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { renderPdfPages } from "./pdfRender.js";

export type FileResult = {
  outputPath: string;
  downloadName: string;
};

/**
 * One page gives a single .jpg. More pages give a .zip with one image each.
 */
export async function convertPdfToJpg(
  inputPath: string,
  outputDirectory: string,
  baseName: string
): Promise<FileResult> {
  const outputDir = path.resolve(outputDirectory);
  fs.mkdirSync(outputDir, { recursive: true });

  const pages = await renderPdfPages(inputPath, { scale: 2, quality: 88 });
  const stamp = Date.now();

  const only = pages[0];
  if (pages.length === 1 && only) {
    const outputPath = path.join(outputDir, `jpg-${stamp}.jpg`);
    fs.writeFileSync(outputPath, only.image);
    return { outputPath, downloadName: `${baseName}.jpg` };
  }

  const zip = new JSZip();
  const pad = String(pages.length).length;
  for (const page of pages) {
    const number = String(page.index + 1).padStart(pad, "0");
    zip.file(`${baseName}-page-${number}.jpg`, page.image);
  }

  const outputPath = path.join(outputDir, `jpg-${stamp}.zip`);
  fs.writeFileSync(
    outputPath,
    await zip.generateAsync({ type: "nodebuffer", compression: "STORE" })
  );
  return { outputPath, downloadName: `${baseName}-jpg.zip` };
}
