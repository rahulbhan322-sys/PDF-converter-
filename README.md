# PDF Converter

A small web app for working with PDFs. Files are processed by your own server and deleted as soon as the download finishes.

| Tool | What you get |
|---|---|
| PDF to Word | A `.docx` that keeps headings, bold/italic, bullets, centering and paragraphs. |
| PDF to Excel | A `.xlsx` with text placed in rows and columns by position, one sheet per page. Numbers become real numbers. |
| PDF to PowerPoint | A `.pptx` with one slide per page. Each slide shows the page exactly; the page text is in the slide notes. |
| PDF to JPG | One `.jpg` for a one-page PDF, or a `.zip` of images for longer ones. |
| Merge PDFs | Combine 2 to 20 PDFs in the order you add them. |
| Shrink size | Re-encodes large images at lower quality, drops metadata, keeps text as text. Two levels: Recommended and Strong. |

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
- `VITE_API_URL` (frontend): where the site finds the API. Default `http://localhost:5000`.

## Tests

```bash
cd backend
npm test
```

The tests build small PDFs on the fly and check every endpoint, including bad input, password-protected files, size limits, rate limiting, and that no temp files are left behind. GitHub Actions runs them, plus the frontend lint and build, on every push.

## API

All endpoints take `multipart/form-data` and return the converted file. Errors come back as JSON with a `message`.

- `POST /api/convert/pdf-to-word` with `file`
- `POST /api/convert/pdf-to-excel` with `file`
- `POST /api/convert/pdf-to-pptx` with `file`
- `POST /api/convert/pdf-to-jpg` with `file`
- `POST /api/convert/merge` with `files` (2 to 20)
- `POST /api/convert/compress` with `file` and optional `level` (`recommended` or `strong`). Sizes come back in the `X-Original-Size` and `X-New-Size` headers.
- `GET /api/health`

Limits: 50 MB per file, 100 pages for JPG and PowerPoint, 60 requests per 15 minutes per IP. Leftover temp files older than an hour are swept automatically.

## Known limits

- PDF to Word and Excel need a PDF with selectable text. Scans return a clear message instead of an empty file.
- PDF to Word works best on resume- and letter-style documents. Tables, multi-column pages and links are not handled well. The PDF's page breaks are not kept, and everything uses Arial.
- PDF to Excel finds columns by position, so irregular layouts can land in the wrong cells.
- PDF to PowerPoint slides are images, so the slide content is not editable.
- Shrink only re-encodes JPEG images. A PDF that is mostly text or uses other image types will barely shrink.
- Password-protected PDFs are rejected with a message. The password is never asked for.

## Project layout

- `backend/` Express + TypeScript API, with tests in `src/__tests__`
- `frontend/` React + Vite site
- `experiments/` Python scripts from early tests. Usage is in each file's header.
