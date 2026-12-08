import fs from "fs";
import path from "path";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import conversionRoutes from "./routes/conversionRoutes.js";
import { createResumeRoutes } from "./routes/resumeRoutes.js";
import { providerFromEnv } from "./ai/provider.js";
import type { AiProvider } from "./ai/provider.js";
import { SEO_PAGES, findPage, renderPage, robotsTxt, siteUrl, sitemapXml } from "./seo.js";

type AppOptions = {
  /** Lets tests supply a fake AI. Defaults to Gemini when a key is set. */
  ai?: AiProvider;
  /** Folder with the built website. When set, the app serves it too. */
  staticDir?: string;
};

export function createApp(options: AppOptions = {}) {
  const app = express();
  app.disable("x-powered-by");

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  // Behind a hosting proxy every visitor can look like one IP, which would
  // make the rate limits hit everyone at once. Set TRUST_PROXY to the number
  // of proxies in front of the app (usually 1).
  const proxies = Number(process.env.TRUST_PROXY);
  if (proxies > 0) app.set("trust proxy", proxies);

  // CORS_ORIGIN can be a comma-separated list. Unset allows any origin,
  // which is fine for local use but should be set when hosting.
  const origins = process.env.CORS_ORIGIN?.split(",").map((o) => o.trim());

  app.use(
    cors({
      origin: origins && origins.length > 0 ? origins : true,
      exposedHeaders: ["Content-Disposition", "X-Original-Size", "X-New-Size"],
    })
  );
  app.use(express.json({ limit: "200kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "OK",
      message: "PDF Toolbox backend is running",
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

  // AI calls use your free quota (or cost money), so they get a tighter limit.
  app.use(
    "/api/resume",
    rateLimit({
      windowMs: 60 * 60 * 1000,
      limit: Number(process.env.AI_RATE_LIMIT_MAX) || 20,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        message: "You have used all your AI requests for this hour. Please try again later.",
      },
    }),
    createResumeRoutes(options.ai ?? providerFromEnv())
  );

  // The built website, so the whole app can run as one service.
  const staticDir = options.staticDir;
  if (staticDir && fs.existsSync(path.join(staticDir, "index.html"))) {
    app.use(express.static(staticDir, { index: false, maxAge: "1h" }));

    app.get("/robots.txt", (req, res) => {
      res.type("text/plain").send(robotsTxt(siteUrl(req)));
    });
    app.get("/sitemap.xml", (req, res) => {
      res.type("application/xml").send(sitemapXml(siteUrl(req)));
    });

    const shell = fs.readFileSync(path.join(staticDir, "index.html"), "utf8");
    app.use((req, res, next) => {
      // HEAD must get the same status as GET (crawlers and monitors use it).
      if ((req.method !== "GET" && req.method !== "HEAD") || req.path.startsWith("/api")) {
        next();
        return;
      }
      // Each known address gets its own title, description and canonical link
      // in the HTML itself, so search engines do not have to run the script.
      // Unknown addresses still show the site, but with a 404 status.
      const page = findPage(req.path);
      res
        .status(page ? 200 : 404)
        .type("html")
        .send(renderPage(shell, page ?? SEO_PAGES[0]!, siteUrl(req)));
    });
  }

  // Upload problems (too big, too many files) get a readable message.
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (error instanceof multer.MulterError) {
      const tooBig = error.code === "LIMIT_FILE_SIZE";
      res.status(tooBig ? 413 : 400).json({
        message: tooBig
          ? "That file is larger than the size limit."
          : "The upload was not accepted. Check the number and size of your files.",
      });
      return;
    }
    next(error);
  });

  // Anything else: always JSON, never a stack trace or file paths.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const type = (error as { type?: string } | null)?.type;
    if (type === "entity.parse.failed") {
      res.status(400).json({ message: "The request was not valid JSON." });
      return;
    }
    if (type === "entity.too.large") {
      res.status(413).json({ message: "That request is too large." });
      return;
    }
    console.error("Unhandled error:", error instanceof Error ? error.message : "unknown");
    res.status(500).json({ message: "Something went wrong. Please try again." });
  });

  return app;
}
