import type { Request } from "express";

import { FAQ } from "./faq.js";

/**
 * The pages search engines should know about. Each one is a real address the
 * site answers, with its own title and description in the HTML.
 *
 * The same paths, titles and descriptions are listed in frontend/src/pages.ts
 * (the browser uses them to update the tab title when someone clicks around).
 * Keep the two in step.
 */
export type SeoPage = { path: string; title: string; description: string };

export const SEO_PAGES: SeoPage[] = [
  {
    path: "/",
    title: "PDF Toolbox - PDF to Word, JPG to PDF, Merge & Compress",
    description:
      "Free online PDF tools: convert PDF to Word, PowerPoint and JPG, turn JPG and Word files into PDF, merge and compress PDFs, and get an AI resume check. No sign-up.",
  },
  {
    path: "/pdf-to-word",
    title: "PDF to Word Converter - Free Online | PDF Toolbox",
    description:
      "Convert a PDF to an editable Word document online for free. Keeps headings, bold text and bullets. No sign-up, and your file is deleted right after.",
  },
  {
    path: "/pdf-to-powerpoint",
    title: "PDF to PowerPoint Converter - Free Online | PDF Toolbox",
    description:
      "Turn each PDF page into a PowerPoint slide. The page text is saved in the slide notes. Free, no sign-up.",
  },
  {
    path: "/pdf-to-jpg",
    title: "PDF to JPG Converter - Free Online | PDF Toolbox",
    description:
      "Convert PDF pages to JPG images online. One page gives a JPG, many pages give a ZIP. Free, no sign-up.",
  },
  {
    path: "/jpg-to-pdf",
    title: "JPG to PDF Converter - Merge Images into One PDF | PDF Toolbox",
    description:
      "Turn JPG and PNG pictures into one PDF, one page per picture. Phone photos stay upright. Free, no sign-up.",
  },
  {
    path: "/word-to-pdf",
    title: "Word to PDF Converter - Free Online | PDF Toolbox",
    description:
      "Convert Word documents (.docx and .doc) to PDF online for free. The layout stays the same. No sign-up, and your file is deleted right after.",
  },
  {
    path: "/merge-pdf",
    title: "Merge PDF - Combine PDF Files Free | PDF Toolbox",
    description:
      "Combine two or more PDF files into one, in the order you add them. Free, no sign-up, and your files are deleted right after.",
  },
  {
    path: "/compress-pdf",
    title: "Compress PDF - Make PDFs Smaller Free | PDF Toolbox",
    description:
      "Make a PDF smaller by shrinking its large images. Choose recommended or strong. Never returns a bigger file. Free, no sign-up.",
  },
  {
    path: "/resume-check",
    title: "AI Resume Checker - Free Resume Review | PDF Toolbox",
    description:
      "Upload your resume PDF (scans work too) and get a score, mistakes to fix, stronger wording and an ATS-friendly rewrite. Tailor it to a job description. Free, no sign-up.",
  },
  {
    path: "/privacy",
    title: "Privacy and Terms | PDF Toolbox",
    description:
      "How PDF Toolbox handles your files: processed on the server, deleted right after, never stored. What is sent to Google for the AI resume check.",
  },
];

export function findPage(requestPath: string): SeoPage | undefined {
  const clean =
    requestPath.length > 1 ? requestPath.replace(/\/+$/, "") : requestPath;
  return SEO_PAGES.find((p) => p.path === clean);
}

/** The public address of the site: SITE_URL if set, else what the visitor used. */
export function siteUrl(req: Request): string {
  const configured = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  return `${req.protocol}://${req.get("host")}`;
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** FAQ data for search engines, from the same questions the page shows. */
function faqJsonLd(path: string): string | null {
  const items = FAQ[path];
  if (!items) return null;
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(([question, answer]) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${json}</script>`;
}

/** Puts a page's own title, description and address into the HTML shell. */
export function renderPage(html: string, page: SeoPage, base: string): string {
  const url = `${base}${page.path === "/" ? "/" : page.path}`;
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);

  const cleaned = html
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<meta\s+name="description"[^>]*>/i, "")
    .replace(/<meta\s+property="og:(title|description|url|image)"[^>]*>/gi, "")
    .replace(/<meta\s+name="twitter:card"[^>]*>/gi, "");

  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    `<meta property="og:image" content="${escapeHtml(base)}/og-image.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n    ");

  const faqTag = faqJsonLd(page.path);
  const all = faqTag ? `${tags}\n    ${faqTag}` : tags;
  return cleaned.replace(/<\/head>/i, `    ${all}\n  </head>`);
}

export function robotsTxt(base: string): string {
  return ["User-agent: *", "Allow: /", "Disallow: /api/", "", `Sitemap: ${base}/sitemap.xml`, ""].join("\n");
}

export function sitemapXml(base: string): string {
  const urls = SEO_PAGES.map(
    (p) => `  <url><loc>${escapeHtml(base + (p.path === "/" ? "/" : p.path))}</loc></url>`
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
