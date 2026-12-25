import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { SEO_PAGES } from "../seo.js";

const HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="description"
      content="Old description"
    />
    <meta property="og:title" content="Old title" />
    <title>Old title</title>
  </head>
  <body><div id="root"></div></body>
</html>`;

let dir = "";
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "site-"));
  fs.writeFileSync(path.join(dir, "index.html"), HTML);
  app = createApp({ staticDir: dir });
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  delete process.env.SITE_URL;
});

describe("search engine pages", () => {
  it("gives every tool address its own title, description and canonical link", async () => {
    const res = await request(app).get("/pdf-to-word").set("Host", "example.com");
    expect(res.status).toBe(200);
    expect(res.text).toContain("<title>PDF to Word Converter - Free Online | PDF Toolbox</title>");
    expect(res.text).toContain('<link rel="canonical" href="http://example.com/pdf-to-word" />');
    expect(res.text).toContain('<meta property="og:image" content="http://example.com/og-image.png" />');
    expect(res.text).toContain('property="og:title" content="PDF to Word Converter');
    // The old tags are replaced, not duplicated.
    expect(res.text).not.toContain("Old title");
    expect(res.text).not.toContain("Old description");
    expect(res.text.match(/<title>/g)).toHaveLength(1);
    expect(res.text).toContain('<div id="root">');
  });

  it("serves the home page and ignores a trailing slash", async () => {
    expect((await request(app).get("/")).status).toBe(200);
    const res = await request(app).get("/jpg-to-pdf/");
    expect(res.status).toBe(200);
    expect(res.text).toContain("JPG to PDF Converter");
  });

  it("answers unknown addresses with the site but a 404 status", async () => {
    const res = await request(app).get("/no-such-page");
    expect(res.status).toBe(404);
    expect(res.text).toContain('<div id="root">');
  });

  it("answers HEAD requests with the same status as GET", async () => {
    expect((await request(app).head("/")).status).toBe(200);
    expect((await request(app).head("/merge-pdf")).status).toBe(200);
    expect((await request(app).head("/no-such-page")).status).toBe(404);
  });

  it("does not touch the API", async () => {
    expect((await request(app).get("/api/health")).status).toBe(200);
    expect((await request(app).get("/api/nothing")).status).toBe(404);
  });

  it("writes the page questions into the HTML as FAQ data", async () => {
    const res = await request(app).get("/jpg-to-pdf").set("Host", "example.com");
    const match = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(res.text);
    expect(match).not.toBeNull();
    const data = JSON.parse(match![1]!);
    expect(data["@type"]).toBe("FAQPage");
    expect(data.mainEntity[0].name).toBe("How do I merge JPG images into one PDF?");
    expect(data.mainEntity[0].acceptedAnswer.text).toMatch(/one page/i);
    // Pages with no questions get no FAQ data.
    const privacy = await request(app).get("/privacy").set("Host", "example.com");
    expect(privacy.text).not.toContain("FAQPage");
  });

  it("keeps the frontend and backend copies of the questions identical", () => {
    const front = path.resolve(__dirname, "../../../frontend/src/faq.ts");
    if (!fs.existsSync(front)) return;
    const back = path.resolve(__dirname, "../faq.ts");
    expect(fs.readFileSync(front, "utf8")).toBe(fs.readFileSync(back, "utf8"));
  });

  it("lists every page in the sitemap", async () => {
    const res = await request(app).get("/sitemap.xml").set("Host", "example.com");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/xml/);
    for (const page of SEO_PAGES) {
      const url = `http://example.com${page.path}`;
      expect(res.text).toContain(`<loc>${url}</loc>`);
    }
  });

  it("points robots.txt at the sitemap and keeps crawlers off the API", async () => {
    const res = await request(app).get("/robots.txt").set("Host", "example.com");
    expect(res.status).toBe(200);
    expect(res.text).toContain("Disallow: /api/");
    expect(res.text).toContain("Sitemap: http://example.com/sitemap.xml");
  });

  it("uses SITE_URL when it is set", async () => {
    process.env.SITE_URL = "https://pdftoolbox.in/";
    const sitemap = await request(app).get("/sitemap.xml");
    expect(sitemap.text).toContain("<loc>https://pdftoolbox.in/merge-pdf</loc>");
    expect(sitemap.text).toContain("<loc>https://pdftoolbox.in/</loc>");
    const page = await request(app).get("/compress-pdf");
    expect(page.text).toContain('href="https://pdftoolbox.in/compress-pdf"');
    delete process.env.SITE_URL;
  });

  it("keeps titles short enough for search results", () => {
    for (const page of SEO_PAGES) {
      expect(page.title.length, page.path).toBeLessThanOrEqual(62);
      expect(page.description.length, page.path).toBeLessThanOrEqual(175);
    }
  });
});
