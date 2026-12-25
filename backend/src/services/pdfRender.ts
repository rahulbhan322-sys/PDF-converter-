import fs from "fs";
import { createCanvas } from "@napi-rs/canvas";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { ConversionError } from "../errors.js";
import { passwordError } from "./pdfGuards.js";

export const MAX_RENDER_PAGES = 100;

export type RenderedPage = {
  index: number; // 0-based
  widthPt: number;
  heightPt: number;
  image: Buffer;
  text: string;
};

type RenderOptions = {
  /** 1 = 72 dpi, 2 = 144 dpi. */
  scale: number;
  /** JPEG quality, 1-100. */
  quality: number;
  includeText?: boolean;
  /** Refuse PDFs with more pages than this (used by OCR, which is slow). */
  maxPages?: number;
};

/** Renders every page of a PDF to a JPEG. Pages are processed one at a time. */
export async function renderPdfPages(
  filePath: string,
  options: RenderOptions
): Promise<RenderedPage[]> {
  const data = new Uint8Array(fs.readFileSync(filePath));

  const task = pdfjs.getDocument({ data, useSystemFonts: true });
  let doc: pdfjs.PDFDocumentProxy;
  try {
    doc = await task.promise;
  } catch (error) {
    await task.destroy().catch(() => {});
    if (error instanceof Error && error.name === "PasswordException") {
      throw passwordError();
    }
    throw new ConversionError("This PDF could not be read. It may be damaged.", 422);
  }

  try {
    if (doc.numPages > MAX_RENDER_PAGES) {
      throw new ConversionError(
        `This PDF has ${doc.numPages} pages. The limit for this tool is ${MAX_RENDER_PAGES}.`,
        413
      );
    }

    if (options.maxPages && doc.numPages > options.maxPages) {
      throw new ConversionError(
        `This scanned PDF has ${doc.numPages} pages. Reading scanned pages (OCR) is limited to ${options.maxPages} pages at a time. Split the PDF and try again.`,
        413
      );
    }

    const pages: RenderedPage[] = [];

    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: options.scale });

      const canvas = createCanvas(
        Math.ceil(viewport.width),
        Math.ceil(viewport.height)
      );
      const context = canvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: context as unknown as CanvasRenderingContext2D,
        canvas: canvas as unknown as HTMLCanvasElement,
        viewport,
      }).promise;

      let text = "";
      if (options.includeText) {
        const content = await page.getTextContent();
        text = content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
      }

      pages.push({
        index: n - 1,
        widthPt: base.width,
        heightPt: base.height,
        image: canvas.toBuffer("image/jpeg", options.quality),
        text,
      });

      page.cleanup();
    }

    return pages;
  } finally {
    await task.destroy();
  }
}
