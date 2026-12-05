
import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { convertPdfToWord, NO_TEXT_ERROR } from "../services/conversionService.js";
import { mergePdfs, compressPdf } from "../services/pdfToolsService.js";

const router = express.Router();

const uploadDirectory = path.resolve("uploads");

const outputDirectory = path.resolve("converted");

fs.mkdirSync(uploadDirectory, { recursive: true });
fs.mkdirSync(outputDirectory, { recursive: true });

const upload = multer({
  dest: uploadDirectory,
  limits: {
    fileSize: 50 * 1024 * 1024,
  },
});

router.post(
  "/pdf-to-word",
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: "Please upload a PDF file.",
        });
      }

      const inputPath = req.file.path;

      const outputPath = await convertPdfToWord(
        inputPath,
        outputDirectory
      );

      if (!fs.existsSync(outputPath)) {
        throw new Error(
          "Conversion completed but the Word file was not created."
        );
      }

      res.download(
        outputPath,
        path.basename(outputPath),
        (error) => {
          if (error) {
            console.error("Download error:", error);
          }

          fs.unlink(inputPath, () => {});
          fs.unlink(outputPath, () => {});
        }
      );
    } catch (error) {
       console.error("PDF to Word conversion error:", error);
console.error(
  "Error details:",
  error instanceof Error ? error.stack : error
);

        if (req.file) {
            fs.unlink(req.file.path, () => {});
      }

      if (error instanceof Error && error.message === NO_TEXT_ERROR) {
        return res.status(422).json({
          message:
            "This PDF has no selectable text (it may be a scan). PDF to Word needs a text-based PDF.",
        });
      }

      res.status(500).json({
        message: "PDF to Word conversion failed.",
      });
    }
  }
);

router.post("/merge", upload.array("files", 20), async (req, res) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const cleanup = () => files.forEach((f) => fs.unlink(f.path, () => {}));

  try {
    if (files.length < 2) {
      cleanup();
      return res.status(400).json({
        message: "Please upload at least two PDF files to merge.",
      });
    }

    const outputPath = await mergePdfs(
      files.map((f) => f.path),
      outputDirectory
    );

    res.download(outputPath, "merged.pdf", (error) => {
      if (error) console.error("Download error:", error);
      cleanup();
      fs.unlink(outputPath, () => {});
    });
  } catch (error) {
    console.error("Merge error:", error);
    cleanup();
    res.status(500).json({
      message: "Merging failed. Make sure all files are valid, unencrypted PDFs.",
    });
  }
});

router.post("/compress", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Please upload a PDF file." });
    }

    const inputPath = req.file.path;
    const { outputPath, originalSize, newSize } = await compressPdf(
      inputPath,
      outputDirectory
    );

    res.setHeader(
      "Access-Control-Expose-Headers",
      "X-Original-Size, X-New-Size"
    );
    res.setHeader("X-Original-Size", String(originalSize));
    res.setHeader("X-New-Size", String(newSize));

    res.download(outputPath, "compressed.pdf", (error) => {
      if (error) console.error("Download error:", error);
      fs.unlink(inputPath, () => {});
      fs.unlink(outputPath, () => {});
    });
  } catch (error) {
    console.error("Compress error:", error);
    if (req.file) fs.unlink(req.file.path, () => {});
    res.status(500).json({
      message: "Compression failed. Make sure the file is a valid, unencrypted PDF.",
    });
  }
});

export default router;