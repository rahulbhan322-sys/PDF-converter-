# PDF Toolbox

A small web app for working with PDFs. Files are processed by your own server and deleted as soon as the download finishes.

| Tool | What you get |
|---|---|
| PDF to Word | A `.docx` that keeps headings, bold/italic, bullets, centering and paragraphs. |
| PDF to PowerPoint | A `.pptx` with one slide per page. Each slide shows the page exactly; the page text is in the slide notes. |
| PDF to JPG | One `.jpg` for a one-page PDF, or a `.zip` of images for longer ones. |
| Merge PDFs | Combine 2 to 20 PDFs in the order you add them. |
| Shrink size | Re-encodes large images at lower quality, drops metadata, keeps text as text. Two levels: Recommended and Strong. |

## Resume check (AI)

Upload a resume PDF and get a score out of 100, a list of mistakes (spelling, grammar, weak bullets, structure, ATS problems), stronger wording for weak lines, a chat to work through the rest, and a one-click download of a rewritten resume as a Word file.

- **Uses Google Gemini.** Create a key at [Google AI Studio](https://aistudio.google.com) and put it in `backend/.env` as `GEMINI_API_KEY=...`. Never commit it; `.env` is git-ignored. Without a key the rest of the app works and the resume tools say they are not set up.
- **Nothing is stored.** The PDF is deleted right after its text is read, and the review and chat are not saved. The browser keeps the text only for the open page.
- **The resume is sent to Google** for analysis. Say so on any public privacy page. The free Gemini tier can use prompts to improve Google's products and has low limits, so use a paid key before opening this to real users. Check Google's current terms.
- **It does not invent facts.** The rewrite keeps your real details and leaves placeholders like `[X%]` where a number would help.
- **Cost control.** AI requests are limited per IP (`AI_RATE_LIMIT_MAX`, default 20 per hour), and the model is swappable in `backend/src/ai/provider.ts`.

## Run it

You need a recent version of Node.js.

```bash
# terminal 1: API on http://localhost:5000
cd backend
npm install
npm run dev

# terminal 2: site on http://localhost:5173
cd frontend
npm install
npm run dev
```

### Settings

Copy `backend/.env.example` and `frontend/.env.example` if you want to change them.

- `PORT` (backend): port for the API. Default `5000`.
- `CORS_ORIGIN` (backend): comma-separated list of sites allowed to call the API. Unset allows any origin, so set it when hosting.
- `RATE_LIMIT_MAX` (backend): requests per IP every 15 minutes. Default `60`.
- `GROQ_API_KEY`, `GROQ_MODEL` (backend, optional): with both AI keys set, Groq answers first (a few seconds) and Gemini is the backup. `AI_PRIMARY=gemini` reverses the order. The privacy page names both.
- `GEMINI_API_KEY`, `GEMINI_MODEL` (backend): for the resume tools. Model defaults to `gemini-3.5-flash`, with `gemini-3.5-flash-lite` as a fallback (`GEMINI_FALLBACK_MODEL`, empty to turn it off) used when the main model is busy, silent or retired. Google retires old versions, so if reviews fail with "model not available", set `GEMINI_MODEL` to a current one.
- `AI_RATE_LIMIT_MAX` (backend): AI requests per IP per hour. Default `20`.
- `TRUST_PROXY` (backend): set to `1` when hosted behind a proxy so rate limits count each visitor, not the proxy.
- `SITE_URL` (backend, optional): the public address, for example `https://pdftoolbox.in`. Used in `sitemap.xml`, `robots.txt` and canonical links. If unset, the address the visitor used is taken instead, so set it once you have a custom domain.
- `VITE_API_URL` (frontend): where the site finds the API. Default `http://localhost:5000`.

## Deploy

The repo is ready to run as one service: the same server serves the website and the API, so there is no CORS to set up.

**On Render (simplest):**

1. Push this repo to GitHub.
2. In Render, choose **New > Blueprint** and pick the repo. It reads `render.yaml`.
3. When asked, paste your `GEMINI_API_KEY`. It is stored in Render, not in git.
4. Open the URL Render gives you.

The free plan sleeps after a quiet period and takes about a minute to wake up. Change `plan` in `render.yaml` to `starter` for an always-on service.

**Anywhere that runs Docker:** `docker build -t pdf-toolbox .` then `docker run -p 10000:10000 -e GEMINI_API_KEY=... pdf-toolbox`. Optional: `--build-arg VITE_CONTACT_EMAIL=you@example.com` adds a contact line to the privacy page.

**Without Docker:** build both parts, then start the backend from the `backend` folder:

```bash
cd frontend && npm ci && npm run build
cd ../backend && npm ci && npm run build && npm start
```

**Before sharing it publicly:**

- Use a paid Gemini key (the free tier can use prompts to improve Google's products, and has low limits).
- Set `TRUST_PROXY=1` behind a proxy. The Docker image and `render.yaml` already do.
- Keep the privacy page accurate if you add ads, analytics or accounts.
## Tests

```bash
cd backend
npm test
```

The tests build small PDFs on the fly and check every endpoint, including bad input, password-protected files, size limits, rate limiting, and that no temp files are left behind. GitHub Actions runs them, plus the frontend lint and build, on every push.

## API

All endpoints take `multipart/form-data` and return the converted file. Errors come back as JSON with a `message`.

- `POST /api/convert/pdf-to-word` with `file`
- `POST /api/convert/pdf-to-pptx` with `file`
- `POST /api/convert/pdf-to-jpg` with `file`
- `POST /api/convert/merge` with `files` (2 to 20)
- `POST /api/convert/compress` with `file` and optional `level` (`recommended` or `strong`). Sizes come back in the `X-Original-Size` and `X-New-Size` headers.
- `POST /api/resume/review` with `file` (PDF, up to 10 MB). Returns `{ review, resumeText }`.
- `POST /api/resume/chat` with JSON `{ resumeText, messages }`. Returns `{ reply }`.
- `POST /api/resume/improve` with JSON `{ resumeText }`. Returns a `.docx`.
- `GET /api/health`

Limits: 50 MB per file, 100 pages for JPG and PowerPoint, 60 requests per 15 minutes per IP. Leftover temp files older than an hour are swept automatically.

## Known limits

- PDF to Word keeps layout only for PDFs with selectable text. Scans (and photos) are read with OCR (Tesseract, `tesseract.js`, English only), up to 5 pages, as plain paragraphs; OCR is slow on a small server.
- PDF to Word works best on resume- and letter-style documents. Tables, multi-column pages and links are not handled well. The PDF's page breaks are not kept, and everything uses Arial.
- PDF to PowerPoint slides are images, so the slide content is not editable.
- Shrink only re-encodes JPEG images. A PDF that is mostly text or uses other image types will barely shrink.
- Password-protected PDFs are rejected with a message. The password is never asked for.

## Project layout

- `backend/` Express + TypeScript API, with tests in `src/__tests__`
- `frontend/` React + Vite site
- `experiments/` Python scripts from early tests. Usage is in each file's header.
