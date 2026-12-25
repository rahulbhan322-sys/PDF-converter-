/** An error whose message is safe to show to the user. */
export class ConversionError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ConversionError";
    this.status = status;
  }
}

export const NO_TEXT_MESSAGE =
  "This PDF has no selectable text (it may be a scan), so there is nothing to convert.";

export const OCR_FAILED_MESSAGE =
  "We could not read any text from this PDF, even by scanning it. Try a clearer, straighter scan or a higher-quality photo.";
