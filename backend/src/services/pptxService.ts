import fs from "fs";
import path from "path";
import pptxgenModule from "pptxgenjs";
import { renderPdfPages } from "./pdfRender.js";
import type { FileResult } from "./imageService.js";

// The package's types describe an ESM default export, but under Node's ESM
// loader the import is the class itself.
type PptxInstance = InstanceType<typeof pptxgenModule.default>;
const PptxGenJS = pptxgenModule as unknown as new () => PptxInstance;

/**
 * One slide per PDF page. Each slide shows the page as an image so the layout
 * is exact; the page's text is added to the slide notes so it can be copied.
 */
export async function convertPdfToPowerPoint(
  inputPath: string,
  outputDirectory: string,
  baseName: string
): Promise<FileResult> {
  const outputDir = path.resolve(outputDirectory);
  fs.mkdirSync(outputDir, { recursive: true });

  const pages = await renderPdfPages(inputPath, {
    scale: 2,
    quality: 85,
    includeText: true,
  });

  const pptx = new PptxGenJS();
  const first = pages[0];
  const slideWidth = first ? first.widthPt / 72 : 10;
  const slideHeight = first ? first.heightPt / 72 : 7.5;
  pptx.defineLayout({ name: "PDF_PAGE", width: slideWidth, height: slideHeight });
  pptx.layout = "PDF_PAGE";

  for (const page of pages) {
    const slide = pptx.addSlide();
    slide.addImage({
      data: `image/jpeg;base64,${page.image.toString("base64")}`,
      x: 0,
      y: 0,
      w: page.widthPt / 72,
      h: page.heightPt / 72,
    });
    if (page.text) slide.addNotes(page.text);
  }

  const outputPath = path.join(outputDir, `pptx-${Date.now()}.pptx`);
  const data = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
  fs.writeFileSync(outputPath, data);

  return { outputPath, downloadName: `${baseName}.pptx` };
}
