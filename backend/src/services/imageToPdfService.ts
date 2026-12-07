import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { ConversionError } from "../errors.js";

export type ImageKind = "jpg" | "png";

// A4 in points. Each page is A4, turned sideways when the picture is wide.
const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 24;

export function detectImage(buffer: Buffer): ImageKind | null {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpg";
  }
  if (
    buffer.length > 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }
  return null;
}

/** Reads the EXIF orientation (1 to 8) from a JPEG. Phones set it instead of rotating pixels. */
export function jpegOrientation(buffer: Buffer): number {
  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) return 1;
    const marker = buffer[offset + 1]!;
    const length = buffer.readUInt16BE(offset + 2);

    if (marker === 0xe1 && buffer.subarray(offset + 4, offset + 10).toString("latin1") === "Exif\0\0") {
      const tiff = offset + 10;
      const little = buffer.toString("latin1", tiff, tiff + 2) === "II";
      const u16 = (at: number) => (little ? buffer.readUInt16LE(at) : buffer.readUInt16BE(at));
      const u32 = (at: number) => (little ? buffer.readUInt32LE(at) : buffer.readUInt32BE(at));

      try {
        const entries = u16(tiff + u32(tiff + 4));
        for (let i = 0; i < entries; i++) {
          const entry = tiff + u32(tiff + 4) + 2 + i * 12;
          if (u16(entry) === 0x0112) {
            const value = u16(entry + 8);
            return value >= 1 && value <= 8 ? value : 1;
          }
        }
      } catch {
        return 1;
      }
      return 1;
    }

    if (marker === 0xda) return 1; // start of image data, no EXIF seen
    offset += 2 + length;
  }
  return 1;
}

/** Bakes the EXIF rotation into the pixels so the page shows the photo upright. */
async function uprightJpeg(buffer: Buffer, orientation: number): Promise<Buffer> {
  const image = await loadImage(buffer);
  const swap = orientation >= 5;
  const canvas = createCanvas(swap ? image.height : image.width, swap ? image.width : image.height);
  const ctx = canvas.getContext("2d");
  const w = image.width;
  const h = image.height;

  switch (orientation) {
    case 2: ctx.transform(-1, 0, 0, 1, w, 0); break;
    case 3: ctx.transform(-1, 0, 0, -1, w, h); break;
    case 4: ctx.transform(1, 0, 0, -1, 0, h); break;
    case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
    case 6: ctx.transform(0, 1, -1, 0, h, 0); break;
    case 7: ctx.transform(0, -1, -1, 0, h, w); break;
    case 8: ctx.transform(0, -1, 1, 0, 0, w); break;
  }

  ctx.drawImage(image, 0, 0);
  return canvas.toBuffer("image/jpeg", 92);
}

/** One page per picture, in the order given. */
export async function convertImagesToPdf(
  inputPaths: string[],
  outputDirectory: string
): Promise<string> {
  const outputDir = path.resolve(outputDirectory);
  fs.mkdirSync(outputDir, { recursive: true });

  const doc = await PDFDocument.create();

  for (const inputPath of inputPaths) {
    const bytes = fs.readFileSync(inputPath);
    const kind = detectImage(bytes);
    if (!kind) {
      throw new ConversionError("Only JPG and PNG pictures are supported.", 400);
    }

    let embedded;
    try {
      if (kind === "png") {
        embedded = await doc.embedPng(new Uint8Array(bytes));
      } else {
        // pdf-lib ignores a Buffer's byte offset, and small files read from disk
        // sit inside a shared pool, so hand it a plain copy.
        const orientation = jpegOrientation(bytes);
        const jpeg = orientation > 1 ? await uprightJpeg(bytes, orientation) : bytes;
        embedded = await doc.embedJpg(new Uint8Array(jpeg));
      }
    } catch {
      throw new ConversionError(
        "One of the pictures could not be read. It may be damaged.",
        422
      );
    }

    const landscape = embedded.width > embedded.height;
    const pageWidth = landscape ? A4.height : A4.width;
    const pageHeight = landscape ? A4.width : A4.height;
    const scale = Math.min(
      (pageWidth - MARGIN * 2) / embedded.width,
      (pageHeight - MARGIN * 2) / embedded.height,
      1
    );
    const width = embedded.width * scale;
    const height = embedded.height * scale;

    const page = doc.addPage([pageWidth, pageHeight]);
    page.drawImage(embedded, {
      x: (pageWidth - width) / 2,
      y: (pageHeight - height) / 2,
      width,
      height,
    });
  }

  const outputPath = path.join(outputDir, `images-${Date.now()}.pdf`);
  fs.writeFileSync(outputPath, await doc.save());
  return outputPath;
}
