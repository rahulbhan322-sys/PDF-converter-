import fs from "fs";
import { PDFDocument } from "pdf-lib";
import { ConversionError } from "../errors.js";

const PASSWORD_MESSAGE =
  "This PDF is password-protected. Remove the password and try again.";

/**
 * Cheap checks run on every upload: the file must look like a PDF and must
 * not be encrypted. Anything else is left for the converter to report.
 */
export async function ensureUsablePdf(filePath: string): Promise<void> {
  const fd = fs.openSync(filePath, "r");
  const head = Buffer.alloc(1024);
  let read = 0;
  try {
    read = fs.readSync(fd, head, 0, 1024, 0);
  } finally {
    fs.closeSync(fd);
  }

  if (!head.subarray(0, read).includes("%PDF-")) {
    throw new ConversionError("That file is not a valid PDF.", 400);
  }

  try {
    await PDFDocument.load(fs.readFileSync(filePath), { updateMetadata: false });
  } catch (error) {
    // pdf-lib's error class does not survive `instanceof`, so match its text.
    if (error instanceof Error && /encrypted/i.test(error.message)) {
      throw new ConversionError(PASSWORD_MESSAGE, 422);
    }
    // Other parse problems are reported by the specific converter.
  }
}

export function passwordError(): ConversionError {
  return new ConversionError(PASSWORD_MESSAGE, 422);
}
