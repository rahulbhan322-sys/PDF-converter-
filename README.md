# PDF Converter

A small web app for working with PDFs. Files are processed on your own machine and deleted after download.

| Tool | Status |
|---|---|
| PDF to Word | Works. Keeps headings, bold/italic, bullets, centering and paragraphs. |
| Merge PDFs | Works. Combine 2 to 20 PDFs. |
| Shrink size | Works, but light: it re-saves the PDF more efficiently and cannot recompress images. |
| PDF to Excel / PowerPoint / JPG | Not built yet. |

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

- `PORT` (backend): port for the API. Default `5000`.
- `VITE_API_URL` (frontend): where the site finds the API. Default `http://localhost:5000`.

## API

All endpoints take `multipart/form-data` and return the converted file.

- `POST /api/convert/pdf-to-word` with `file`
- `POST /api/convert/merge` with `files` (2 to 20)
- `POST /api/convert/compress` with `file`. Sizes come back in the `X-Original-Size` and `X-New-Size` headers.
- `GET /api/health`

Uploads are limited to 50 MB.

## Known limits

- PDF to Word works best on text-based, resume or letter style documents. Tables, multi-column pages and scans do not convert well. Scans return a clear error.
- Links are not kept, and the PDF's page breaks are not kept.
- Everything in the Word file uses Arial.

## Project layout

- `backend/` Express + TypeScript API
- `frontend/` React + Vite site
- `experiments/` Python scripts from early tests. Usage is in each file's header.
