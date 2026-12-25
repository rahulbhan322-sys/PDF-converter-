import fs from "fs";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Response } from "supertest";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { createCanvas } from "@napi-rs/canvas";
import { Document, Packer, Paragraph, TextRun } from "docx";
import { createApp } from "../app.js";
import { jpegOrientation } from "../services/imageToPdfService.js";
import { officeAvailable } from "../services/wordToPdfService.js";
import { outputDirectory, uploadDirectory } from "../routes/conversionRoutes.js";
import {
  blankPagesPdf,
  denseStyledPdf,
  encryptedPdf,
  imageHeavyPdf,
  resumeLikePdf,
  scannedResumePdf,
  tablePdf,
  textlessPdf,
} from "./fixtures.js";

const app = createApp();

function binary(res: Response, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on("data", (chunk: Buffer) => chunks.push(chunk));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
}

function post(url: string) {
  return request(app).post(url).buffer(true).parse(binary);
}

function tempFiles(): string[] {
  return [uploadDirectory, outputDirectory].flatMap((dir) =>
    fs.readdirSync(dir).filter((name) => name !== ".gitkeep")
  );
}

let filesBefore: string[] = [];

beforeAll(() => {
  filesBefore = tempFiles();
});

afterAll(() => {
  // Every request must clean up after itself, including failed ones.
  expect(tempFiles()).toEqual(filesBefore);
});

describe("health", () => {
  it("reports OK", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("OK");
  });
});

describe("input checks", () => {
  it("rejects a request with no file", async () => {
    const res = await request(app).post("/api/convert/pdf-to-word");
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/upload a PDF/i);
  });

  it("rejects a file that is not a PDF", async () => {
    const res = await request(app)
      .post("/api/convert/pdf-to-word")
      .attach("file", Buffer.from("just some text"), "fake.pdf");
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not a valid PDF/i);
  });

  it("reports a damaged PDF clearly instead of a generic failure", async () => {
    const damaged = Buffer.from("%PDF-1.4\nthis is not really a pdf, just a header\n%%EOF");
    for (const tool of ["pdf-to-word", "pdf-to-jpg", "pdf-to-pptx", "compress"]) {
      const res = await request(app)
        .post(`/api/convert/${tool}`)
        .attach("file", damaged, "broken.pdf");
      expect(res.status, tool).toBe(422);
      expect(res.body.message, tool).toMatch(/could not be read/i);
    }
  });

  it("reports password-protected PDFs clearly", async () => {
    const res = await request(app)
      .post("/api/convert/pdf-to-word")
      .attach("file", await encryptedPdf(), "locked.pdf");
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/password/i);
  });

  it("rejects files over 50 MB", async () => {
    const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(51 * 1024 * 1024)]);
    const res = await request(app)
      .post("/api/convert/compress")
      .attach("file", big, "big.pdf");
    expect(res.status).toBe(413);
    expect(res.body.message).toMatch(/larger than/i);
  });
});

describe("PDF to Word", () => {
  it("turns away a PDF that needs too much memory, and keeps working afterwards", async () => {
    process.env.WORD_WORKER_HEAP_MB = "32";
    try {
      const heavy = await request(app)
        .post("/api/convert/pdf-to-word")
        .attach("file", await denseStyledPdf(20), "heavy.pdf");
      expect(heavy.status).toBe(413);
      expect(heavy.body.message).toMatch(/too complex/i);
    } finally {
      delete process.env.WORD_WORKER_HEAP_MB;
    }
    const normal = await post("/api/convert/pdf-to-word").attach("file", await resumeLikePdf(), "resume.pdf");
    expect(normal.status).toBe(200);
  });

  it("keeps bold text, bullets and centering", async () => {
    const res = await post("/api/convert/pdf-to-word").attach("file", await resumeLikePdf(), "resume.pdf");
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("resume.docx");

    const zip = await JSZip.loadAsync(res.body as Buffer);
    const xml = await zip.file("word/document.xml")!.async("string");

    expect(xml).toContain("JANE EXAMPLE");
    expect(xml).toContain("Wrote automated tests");
    expect(xml).toContain("<w:b/>"); // bold run
    expect(xml).toContain("<w:numPr>"); // real bullet
    expect(xml).toContain('<w:jc w:val="center"/>'); // centered name
    expect(xml).not.toContain("•"); // bullet glyph removed from the text
  });

  it("joins wrapped lines into one paragraph", async () => {
    const res = await post("/api/convert/pdf-to-word").attach("file", await resumeLikePdf(), "resume.pdf");
    const zip = await JSZip.loadAsync(res.body as Buffer);
    const xml = await zip.file("word/document.xml")!.async("string");
    const joined = xml.replace(/<[^>]+>/g, "");
    expect(joined).toContain("tests for the checkout flow and reported defects");
  });

  it("turns down a PDF that is too long instead of running the server out of memory", async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 81; i++) doc.addPage([300, 300]);
    const res = await request(app)
      .post("/api/convert/pdf-to-word")
      .attach("file", Buffer.from(await doc.save()), "long.pdf");
    expect(res.status).toBe(413);
    expect(res.body.message).toMatch(/81 pages/);
  });

  it("says so when the PDF has no text", async () => {
    const res = await request(app)
      .post("/api/convert/pdf-to-word")
      .attach("file", await textlessPdf(), "scan.pdf");
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/could not read any text/i);
  });

  it("reads a scanned PDF with OCR and keeps the text and bullets", async () => {
    const res = await post("/api/convert/pdf-to-word").attach("file", await scannedResumePdf(), "scan.pdf");
    expect(res.status).toBe(200);
    const zip = await JSZip.loadAsync(res.body as Buffer);
    const xml = await zip.file("word/document.xml")!.async("string");
    const text = xml.replace(/<[^>]+>/g, "");
    expect(text).toContain("EXPERIENCE");
    expect(text).toContain("Playwright");
    expect(text).toContain("jane@example.com");
    expect(xml).toContain("<w:numPr>"); // lines starting with "-" became real bullets
  }, 60_000);

  it("refuses a scanned PDF with too many pages", async () => {
    const res = await request(app)
      .post("/api/convert/pdf-to-word")
      .attach("file", await blankPagesPdf(6), "long-scan.pdf");
    expect(res.status).toBe(413);
    expect(res.body.message).toMatch(/limited to 5 pages/i);
  });
});

describe("PDF to JPG", () => {
  it("returns one JPEG for a one-page PDF", async () => {
    const res = await post("/api/convert/pdf-to-jpg").attach("file", await tablePdf(), "table.pdf");
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("table.jpg");
    const body = res.body as Buffer;
    expect(body[0]).toBe(0xff);
    expect(body[1]).toBe(0xd8);
  });

  it("returns a zip with one image per page for a longer PDF", async () => {
    const res = await post("/api/convert/pdf-to-jpg").attach("file", await resumeLikePdf(2), "multi.pdf");
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain(".zip");
    const zip = await JSZip.loadAsync(res.body as Buffer);
    expect(Object.keys(zip.files)).toHaveLength(2);
  });
});

describe("PDF to PowerPoint", () => {
  it("makes one slide per page and keeps the text in notes", async () => {
    const res = await post("/api/convert/pdf-to-pptx").attach("file", await resumeLikePdf(2), "deck.pdf");
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("deck.pptx");

    const zip = await JSZip.loadAsync(res.body as Buffer);
    const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    expect(slides).toHaveLength(2);

    const notes = Object.keys(zip.files).filter((n) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n));
    expect(notes.length).toBeGreaterThan(0);
    const notesXml = await zip.file(notes[0]!)!.async("string");
    expect(notesXml).toContain("JANE EXAMPLE");
  });
});

describe("merge", () => {
  it("combines PDFs in order", async () => {
    const res = await post("/api/convert/merge")
      .attach("files", await resumeLikePdf(2), "a.pdf")
      .attach("files", await tablePdf(), "b.pdf");
    expect(res.status).toBe(200);
    const merged = await PDFDocument.load(res.body as Buffer);
    expect(merged.getPageCount()).toBe(3);
  });

  it("needs at least two files", async () => {
    const res = await request(app)
      .post("/api/convert/merge")
      .attach("files", await tablePdf(), "a.pdf");
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/at least 2/i);
  });
});

describe("JPG to PDF", () => {
  function picture(width: number, height: number, type: "jpeg" | "png") {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#3a7bd5";
    ctx.fillRect(0, 0, width, height);
    return type === "jpeg" ? canvas.toBuffer("image/jpeg", 80) : canvas.toBuffer("image/png");
  }

  it("makes one page per picture, in order, turning wide pictures sideways", async () => {
    const res = await post("/api/convert/jpg-to-pdf")
      .attach("files", picture(600, 800, "jpeg"), "a.jpg")
      .attach("files", picture(900, 400, "png"), "b.png");
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toMatch(/images\.pdf/);

    const pdf = await PDFDocument.load(res.body as Buffer);
    expect(pdf.getPageCount()).toBe(2);
    const first = pdf.getPage(0).getSize();
    const second = pdf.getPage(1).getSize();
    expect(first.height).toBeGreaterThan(first.width);
    expect(second.width).toBeGreaterThan(second.height);
  });

  it("rejects files that are not JPG or PNG", async () => {
    const res = await request(app)
      .post("/api/convert/jpg-to-pdf")
      .attach("files", Buffer.from("not a picture"), "a.jpg");
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/JPG and PNG/);
  });

  it("needs at least one picture", async () => {
    const res = await request(app).post("/api/convert/jpg-to-pdf");
    expect(res.status).toBe(400);
  });

  it("reads the rotation a phone stores in a photo", () => {
    // A tiny JPEG header with an EXIF block that says "rotate 90° clockwise" (6).
    const exif = Buffer.from([
      0xff, 0xd8, 0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
      0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01,
      0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0xff, 0xda,
    ]);
    expect(jpegOrientation(exif)).toBe(6);
    expect(jpegOrientation(picture(10, 10, "jpeg"))).toBe(1);
  });
});

describe.skipIf(!officeAvailable())("Word to PDF", () => {
  async function wordFile(text: string): Promise<Buffer> {
    const doc = new Document({
      sections: [{ children: [new Paragraph({ children: [new TextRun(text)] })] }],
    });
    return Packer.toBuffer(doc);
  }

  it("turns a .docx into a PDF with the same text", async () => {
    const res = await post("/api/convert/word-to-pdf").attach(
      "file",
      await wordFile("Quarterly report for the team"),
      "report.docx"
    );
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toMatch(/report\.pdf/);

    const body = res.body as Buffer;
    expect(body.subarray(0, 5).toString()).toBe("%PDF-");
    const pdf = await PDFDocument.load(body);
    expect(pdf.getPageCount()).toBe(1);
  }, 120_000);

  it("rejects a file that is not a Word document", async () => {
    const res = await request(app)
      .post("/api/convert/word-to-pdf")
      .attach("file", Buffer.from("just text"), "notes.docx");
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not a Word file/i);
  });

  it("reports a damaged Word file instead of failing", async () => {
    const broken = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("garbage")]);
    const res = await request(app)
      .post("/api/convert/word-to-pdf")
      .attach("file", broken, "broken.docx");
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/could not be converted/i);
  }, 120_000);
});

describe("compress", () => {
  it("shrinks image-heavy PDFs and keeps them valid", async () => {
    const input = await imageHeavyPdf();
    const res = await post("/api/convert/compress").attach("file", input, "photos.pdf");
    expect(res.status).toBe(200);

    const before = Number(res.headers["x-original-size"]);
    const after = Number(res.headers["x-new-size"]);
    expect(before).toBe(input.length);
    expect(after).toBeLessThan(before * 0.6);

    const out = await PDFDocument.load(res.body as Buffer);
    expect(out.getPageCount()).toBe(1);
  });

  it("strong mode is at least as small as recommended", async () => {
    const input = await imageHeavyPdf();
    const normal = await post("/api/convert/compress").attach("file", input, "p.pdf");
    const strong = await post("/api/convert/compress")
      .field("level", "strong")
      .attach("file", input, "p.pdf");
    expect((strong.body as Buffer).length).toBeLessThanOrEqual((normal.body as Buffer).length);
  });

  it("never returns a bigger file than it was given", async () => {
    const input = await tablePdf();
    const res = await post("/api/convert/compress").attach("file", input, "t.pdf");
    expect(res.status).toBe(200);
    expect(Number(res.headers["x-new-size"])).toBeLessThanOrEqual(input.length);
  });
});

describe("rate limiting", () => {
  it("returns 429 after too many requests", async () => {
    process.env.RATE_LIMIT_MAX = "2";
    const limited = createApp();
    delete process.env.RATE_LIMIT_MAX;

    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await request(limited).post("/api/convert/merge");
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 2)).toEqual([400, 400]);
    expect(statuses.slice(2)).toEqual([429, 429]);
  });
});

// Keep the path import used for clarity of where files are checked.
void path;
