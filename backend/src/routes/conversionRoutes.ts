import express from "express";
import type { Request, RequestHandler } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { ConversionError } from "../errors.js";
import { convertPdfToWord } from "../services/conversionService.js";
import { convertPdfToExcel } from "../services/excelService.js";
import { convertPdfToJpg } from "../services/imageService.js";
import { convertPdfToPowerPoint } from "../services/pptxService.js";
import { ensureUsablePdf } from "../services/pdfGuards.js";
import { convertImagesToPdf, detectImage } from "../services/imageToPdfService.js";
import { convertWordToPdf, detectWord } from "../services/wordToPdfService.js";
import {
  compressPdf,
  mergePdfs,
  parseCompressLevel,
} from "../services/pdfToolsService.js";

export const uploadDirectory = path.resolve("uploads");
export const outputDirectory = path.resolve("converted");

fs.mkdirSync(uploadDirectory, { recursive: true });
fs.mkdirSync(outputDirectory, { recursive: true });

const MAX_FILES = 20;

const upload = multer({
  dest: uploadDirectory,
  limits: { fileSize: 50 * 1024 * 1024, files: MAX_FILES },
});

type Result = {
  outputPath: string;
  downloadName: string;
  headers?: Record<string, string>;
};

type Job = (inputs: string[], req: Request) => Promise<Result>;

function uploadedFiles(req: Request): Express.Multer.File[] {
  if (req.file) return [req.file];
  return Array.isArray(req.files) ? req.files : [];
}

function safeBaseName(file: Express.Multer.File): string {
  const base = path
    .basename(file.originalname, path.extname(file.originalname))
    .replace(/[^\w.\- ]+/g, "_")
    .trim();
  return base || "document";
}

function sendError(res: express.Response, error: unknown): void {
  if (error instanceof ConversionError) {
    res.status(error.status).json({ message: error.message });
    return;
  }

  console.error("Conversion error:", error instanceof Error ? error.stack : error);
  res.status(500).json({
    message: "Something went wrong while converting this file. Please try again.",
  });
}

type InputKind = "pdf" | "image" | "word";

const INPUT_NOUN: Record<InputKind, string> = {
  pdf: "PDF",
  image: "JPG or PNG picture",
  word: "Word (.docx or .doc) file",
};

function ensureUsableInput(kind: InputKind, filePath: string): Promise<void> | void {
  if (kind === "pdf") return ensureUsablePdf(filePath);

  const head = fs.readFileSync(filePath).subarray(0, 16);
  if (kind === "image" && !detectImage(head)) {
    throw new ConversionError("Only JPG and PNG pictures are supported.", 400);
  }
  if (kind === "word" && !detectWord(head)) {
    throw new ConversionError("That is not a Word file. Choose a .docx or .doc file.", 400);
  }
}

function handle(minFiles: number, job: Job, kind: InputKind = "pdf"): RequestHandler {
  return async (req, res) => {
    const files = uploadedFiles(req);
    const cleanup = () => files.forEach((f) => fs.unlink(f.path, () => {}));

    try {
      if (files.length < minFiles) {
        throw new ConversionError(
          minFiles > 1
            ? `Please upload at least ${minFiles} ${INPUT_NOUN[kind]}s.`
            : `Please upload a ${INPUT_NOUN[kind]}.`,
          400
        );
      }

      for (const file of files) await ensureUsableInput(kind, file.path);

      const result = await job(
        files.map((f) => f.path),
        req
      );

      for (const [name, value] of Object.entries(result.headers ?? {})) {
        res.setHeader(name, value);
      }

      res.download(result.outputPath, result.downloadName, (error) => {
        if (error) console.error("Download error:", error);
        cleanup();
        fs.unlink(result.outputPath, () => {});
      });
    } catch (error) {
      cleanup();
      sendError(res, error);
    }
  };
}

const router = express.Router();

function firstFile(req: Request): Express.Multer.File {
  const file = uploadedFiles(req)[0];
  if (!file) throw new ConversionError("Please upload a file.", 400);
  return file;
}

router.post(
  "/pdf-to-word",
  upload.single("file"),
  handle(1, async ([input], req) => {
    const file = firstFile(req);
    const outputPath = await convertPdfToWord(input!, outputDirectory);
    return { outputPath, downloadName: `${safeBaseName(file)}.docx` };
  })
);

router.post(
  "/pdf-to-excel",
  upload.single("file"),
  handle(1, async ([input], req) => {
    const file = firstFile(req);
    const result = await convertPdfToExcel(input!, outputDirectory, safeBaseName(file));
    return { outputPath: result.outputPath, downloadName: result.downloadName };
  })
);

router.post(
  "/pdf-to-pptx",
  upload.single("file"),
  handle(1, async ([input], req) => {
    const file = firstFile(req);
    const result = await convertPdfToPowerPoint(input!, outputDirectory, safeBaseName(file));
    return { outputPath: result.outputPath, downloadName: result.downloadName };
  })
);

router.post(
  "/pdf-to-jpg",
  upload.single("file"),
  handle(1, async ([input], req) => {
    const file = firstFile(req);
    const result = await convertPdfToJpg(input!, outputDirectory, safeBaseName(file));
    return { outputPath: result.outputPath, downloadName: result.downloadName };
  })
);

router.post(
  "/jpg-to-pdf",
  upload.array("files", MAX_FILES),
  handle(
    1,
    async (inputs) => {
      const outputPath = await convertImagesToPdf(inputs, outputDirectory);
      return { outputPath, downloadName: "images.pdf" };
    },
    "image"
  )
);

router.post(
  "/word-to-pdf",
  upload.single("file"),
  handle(
    1,
    async ([input], req) => {
      const file = firstFile(req);
      const kind = detectWord(fs.readFileSync(input!).subarray(0, 16)) ?? "docx";
      const outputPath = await convertWordToPdf(input!, outputDirectory, kind);
      return { outputPath, downloadName: `${safeBaseName(file)}.pdf` };
    },
    "word"
  )
);

router.post(
  "/merge",
  upload.array("files", MAX_FILES),
  handle(2, async (inputs) => {
    const outputPath = await mergePdfs(inputs, outputDirectory);
    return { outputPath, downloadName: "merged.pdf" };
  })
);

router.post(
  "/compress",
  upload.single("file"),
  handle(1, async ([input], req) => {
    const file = firstFile(req);
    const level = parseCompressLevel((req.body as { level?: unknown } | undefined)?.level);
    const result = await compressPdf(input!, outputDirectory, level);
    return {
      outputPath: result.outputPath,
      downloadName: `${safeBaseName(file)}-compressed.pdf`,
      headers: {
        "X-Original-Size": String(result.originalSize),
        "X-New-Size": String(result.newSize),
      },
    };
  })
);

export default router;
