import express from "express";
import type { Response } from "express";
import multer from "multer";
import fs from "fs";
import { ConversionError, OCR_FAILED_MESSAGE } from "../errors.js";
import { ocrPdfText } from "../services/ocrService.js";
import {
  MAX_RESUME_CHARS,
  chatAboutResume,
  improveResume,
  reviewResume,
  tailorResume,
  validateChatBody,
  validateJobDescription,
} from "../ai/resumeAi.js";
import type { AiProvider } from "../ai/provider.js";
import { extractPdfText } from "../services/conversionService.js";
import { ensureUsablePdf } from "../services/pdfGuards.js";
import { buildResumeDocx } from "../services/resumeDocx.js";
import { uploadDirectory } from "./conversionRoutes.js";

function sendError(res: Response, error: unknown): void {
  if (error instanceof ConversionError) {
    res.status(error.status).json({ message: error.message });
    return;
  }
  // Never log request bodies: they contain a person's resume.
  console.error("Resume tool error:", error instanceof Error ? error.message : "unknown");
  res.status(500).json({ message: "Something went wrong. Please try again." });
}

function requireResumeText(body: unknown): string {
  const text = (body as { resumeText?: unknown } | undefined)?.resumeText;
  if (typeof text !== "string" || text.trim().length < 50) {
    throw new ConversionError("Review a resume first.", 400);
  }
  return text.trim();
}

export function createResumeRoutes(ai: AiProvider) {
  const router = express.Router();

  const upload = multer({
    dest: uploadDirectory,
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  });

  // Upload a PDF, get a review back. Nothing is stored.
  router.post("/review", upload.single("file"), async (req, res) => {
    const file = req.file;
    try {
      if (!file) throw new ConversionError("Please upload your resume as a PDF.", 400);
      await ensureUsablePdf(file.path);

      let text = (await extractPdfText(file.path)).trim();
      let readByOcr = false;
      if (text.length < 50) {
        // No selectable text: probably a scan or a photo, so read it with OCR.
        text = (await ocrPdfText(file.path)).trim();
        readByOcr = true;
        if (text.length < 50) throw new ConversionError(OCR_FAILED_MESSAGE, 422);
      }

      const review = await reviewResume(ai, text);
      res.json({
        review,
        resumeText: text.slice(0, MAX_RESUME_CHARS),
        readByOcr,
      });
    } catch (error) {
      sendError(res, error);
    } finally {
      if (file) fs.unlink(file.path, () => {});
    }
  });

  router.post("/chat", async (req, res) => {
    try {
      const { resumeText, messages } = validateChatBody(req.body);
      const reply = await chatAboutResume(ai, resumeText, messages);
      res.json({ reply });
    } catch (error) {
      sendError(res, error);
    }
  });

  // Compares the resume with a pasted job description.
  router.post("/tailor", async (req, res) => {
    try {
      const resumeText = requireResumeText(req.body);
      const jobDescription = validateJobDescription(
        (req.body as { jobDescription?: unknown } | undefined)?.jobDescription
      );
      res.json({ tailoring: await tailorResume(ai, resumeText, jobDescription) });
    } catch (error) {
      sendError(res, error);
    }
  });

  // Rewrites the whole resume and returns it as a Word file.
  router.post("/improve", async (req, res) => {
    try {
      const resumeText = requireResumeText(req.body);
      const improved = await improveResume(ai, resumeText);
      const buffer = await buildResumeDocx(improved);

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      res.setHeader("Content-Disposition", 'attachment; filename="improved-resume.docx"');
      res.send(buffer);
    } catch (error) {
      sendError(res, error);
    }
  });

  return router;
}
