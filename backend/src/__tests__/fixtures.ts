import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";

/** A resume-style page: centered name, heading, bullets and wrapped text. */
export async function resumeLikePdf(pages = 1): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  for (let p = 0; p < pages; p++) {
    const page = doc.addPage([595, 842]);
    const { width } = page.getSize();

    const name = "JANE EXAMPLE";
    page.drawText(name, {
      x: (width - bold.widthOfTextAtSize(name, 22)) / 2,
      y: 780,
      size: 22,
      font: bold,
    });

    page.drawText("EXPERIENCE", { x: 50, y: 730, size: 14.5, font: bold });

    const bullets = [
      ["• Wrote automated tests for the checkout flow and reported defects"],
      ["• Reviewed pull requests every day"],
    ];
    let y = 705;
    for (const [text] of bullets) {
      page.drawText(text!, { x: 50, y, size: 11, font: regular });
      y -= 18;
    }

    // One bullet that wraps onto a second line, with a bold run in it.
    page.drawText("• Wrote automated tests for the checkout flow and", {
      x: 50,
      y: 660,
      size: 11,
      font: regular,
    });
    page.drawText("Playwright", { x: 330, y: 660, size: 11, font: bold });
    page.drawText("tests for the checkout flow and reported defects early.", {
      x: 62,
      y: 648,
      size: 11,
      font: regular,
    });
  }

  return Buffer.from(await doc.save());
}

/** Three columns: Item, Qty, Price. The header row is bold. */
export async function tablePdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);

  const rows: Array<[string, string, string]> = [
    ["Item", "Qty", "Price"],
    ["Notebook", "12", "9.75"],
    ["Desk", "3", "1,250.50"],
  ];

  rows.forEach((row, r) => {
    const y = 760 - r * 24;
    row.forEach((text, c) => {
      page.drawText(text, {
        x: 60 + c * 180,
        y,
        size: 12,
        font: r === 0 ? bold : regular,
      });
    });
  });

  return Buffer.from(await doc.save());
}

/** A blank page, like a scan with no text layer. */
export async function textlessPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  return Buffer.from(await doc.save());
}

/** One page holding a large, noisy JPEG that compresses well when re-encoded. */
export async function imageHeavyPdf(): Promise<Buffer> {
  const size = 2000;
  const canvas = createCanvas(size, size);
  const context = canvas.getContext("2d");
  const data = context.createImageData(size, size);

  for (let i = 0; i < data.data.length; i += 4) {
    const noise = Math.floor(Math.random() * 90);
    data.data[i] = (i / 4 / size) % 256;
    data.data[i + 1] = (i / 4) % 256;
    data.data[i + 2] = 128;
    data.data[i] = Math.min(255, (data.data[i] ?? 0) + noise);
    data.data[i + 3] = 255;
  }
  context.putImageData(data, 0, 0);

  const doc = await PDFDocument.create();
  const jpg = await doc.embedJpg(canvas.toBuffer("image/jpeg", 95));
  const page = doc.addPage([595, 842]);
  page.drawImage(jpg, { x: 20, y: 200, width: 555, height: 555 });
  return Buffer.from(await doc.save());
}

/** A PDF that declares encryption, which pdf-lib refuses to open. */
export async function encryptedPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.addPage();
  doc.context.trailerInfo.Encrypt = doc.context.obj({
    Filter: PDFName.of("Standard"),
  });
  return Buffer.from(await doc.save());
}

/** Every word in its own font, size and colour: the kind of PDF that needs a lot of memory to read. */
export async function denseStyledPdf(pages = 20): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const fonts = [
    await doc.embedFont(StandardFonts.Helvetica),
    await doc.embedFont(StandardFonts.HelveticaBold),
    await doc.embedFont(StandardFonts.TimesRomanItalic),
    await doc.embedFont(StandardFonts.Courier),
  ];
  const words = "alpha beta gamma delta epsilon zeta theta iota kappa lambda sigma omega".split(" ");
  for (let p = 0; p < pages; p++) {
    const page = doc.addPage([595, 842]);
    for (let line = 0; line < 60; line++) {
      let x = 40;
      for (let w = 0; w < 14; w++) {
        const text = `${words[(p + line + w) % 12]} `;
        const size = 8 + ((line + w) % 4);
        page.drawText(text, { x, y: 810 - line * 13, size, font: fonts[(line + w) % 4]! });
        x += text.length * size * 0.55 + 2;
      }
    }
  }
  return Buffer.from(await doc.save());
}

const SCAN_LINES = [
  "JANE EXAMPLE",
  "QA Engineer | jane@example.com | +91 98765 43210",
  "",
  "EXPERIENCE",
  "Acme Corp - QA Engineer (Jan 2023 - Present)",
  "- Wrote automated tests for the checkout flow in Playwright",
  "- Reduced regression time by 40% using parallel runs",
  "- Reported and tracked defects in Jira",
  "",
  "EDUCATION",
  "B.Tech Computer Science, Example University, 2022",
  "",
  "SKILLS",
  "Playwright, Selenium, SQL, JIRA, API testing",
];

/** A resume that is only a picture of text (no text layer), like a scan or a photo. */
export async function scannedResumePdf(): Promise<Buffer> {
  const canvas = createCanvas(1240, 1754);
  const g = canvas.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 1240, 1754);
  g.fillStyle = "#222222";
  SCAN_LINES.forEach((text, i) => {
    const heading = text !== "" && /^[A-Z ]+$/.test(text);
    g.font = `${i === 0 ? "bold 52px" : heading ? "bold 34px" : "30px"} Arial`;
    g.fillText(text, 90, 130 + i * 62);
  });
  const doc = await PDFDocument.create();
  const image = await doc.embedJpg(canvas.toBuffer("image/jpeg", 80));
  const page = doc.addPage([595, 842]);
  page.drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
  return Buffer.from(await doc.save());
}

/** Several blank pages with no text, to test page limits. */
export async function blankPagesPdf(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([595, 842]);
  return Buffer.from(await doc.save());
}
