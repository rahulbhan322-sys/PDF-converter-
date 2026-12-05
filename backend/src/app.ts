import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import conversionRoutes from "./routes/conversionRoutes.js";

export function createApp() {
  const app = express();

  // CORS_ORIGIN can be a comma-separated list. Unset allows any origin,
  // which is fine for local use but should be set when hosting.
  const origins = process.env.CORS_ORIGIN?.split(",").map((o) => o.trim());

  app.use(
    cors({
      origin: origins && origins.length > 0 ? origins : true,
      exposedHeaders: ["Content-Disposition", "X-Original-Size", "X-New-Size"],
    })
  );
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "OK",
      message: "PDF Converter backend is running",
    });
  });

  app.use(
    "/api/convert",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: Number(process.env.RATE_LIMIT_MAX) || 60,
      standardHeaders: true,
      legacyHeaders: false,
      message: { message: "Too many requests. Please try again in a few minutes." },
    }),
    conversionRoutes
  );

  // Upload problems (too big, too many files) get a readable message.
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (error instanceof multer.MulterError) {
      const tooBig = error.code === "LIMIT_FILE_SIZE";
      res.status(tooBig ? 413 : 400).json({
        message: tooBig
          ? "That file is larger than the 50 MB limit."
          : "The upload was not accepted. Check the number and size of your files.",
      });
      return;
    }
    next(error);
  });

  return app;
}
