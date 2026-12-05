import fs from "fs";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Response } from "supertest";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { createApp } from "../app.js";
import { outputDirectory, uploadDirectory } from "../routes/conversionRoutes.js";
import {
  encryptedPdf,
  imageHeavyPdf,
  resumeLikePdf,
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
    for (const tool of ["pdf-to-word", "pdf-to-excel", "pdf-to-jpg", "pdf-to-pptx", "compress"]) {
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

  it("says so when the PDF has no text", async () => {
    const res = await request(app)
      .post("/api/convert/pdf-to-word")
      .attach("file", await textlessPdf(), "scan.pdf");
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/no selectable text/i);
  });
});

describe("PDF to Excel", () => {
  it("puts table cells in rows and columns, with numbers as numbers", async () => {
    const res = await post("/api/convert/pdf-to-excel").attach("file", await tablePdf(), "table.pdf");
    expect(res.status).toBe(200);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheet = workbook.getWorksheet("Page 1")!;

    expect(sheet.getCell("A1").value).toBe("Item");
    expect(sheet.getCell("B1").value).toBe("Qty");
    expect(sheet.getCell("C1").value).toBe("Price");
    expect(sheet.getCell("A2").value).toBe("Notebook");
    expect(sheet.getCell("B2").value).toBe(12);
    expect(sheet.getCell("C3").value).toBe(1250.5);
    expect(sheet.getCell("A1").font?.bold).toBe(true);
  });

  it("says so when the PDF has no text", async () => {
    const res = await request(app)
      .post("/api/convert/pdf-to-excel")
      .attach("file", await textlessPdf(), "scan.pdf");
    expect(res.status).toBe(422);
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
