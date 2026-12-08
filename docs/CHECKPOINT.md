# PDF Toolbox: checkpoint (8 December 2026)

A snapshot of where the project stands, so work can continue in a fresh session.
No secrets are in this file. The Gemini key lives only in `backend/.env` and in Render's dashboard.

## 1. What the project is

**PDF Toolbox** is a free web app (no sign-up, no database, files deleted right after processing).

- Live site: **https://pdftoolbox.in** (`www` redirects to it). Render address behind it: `pdfile-wtr4.onrender.com`.
- Repo: https://github.com/rahulbhan322-sys/PDF-converter- (public, branch `main`, MIT license).
- Latest pushed commit: `5c13743` "Give every tool its own page, plus sitemap and robots.txt". Working tree was clean after the push.
- Stack: React 19 + Vite (frontend), Express 5 + TypeScript (backend), Gemini `gemini-3.5-flash` (AI resume check), LibreOffice (Word to PDF). One Docker container on Render's free plan serves both the site and the API.
- Full design write-up: `docs/PDF-Toolbox-System-Design.pdf` (17 pages; git-ignored because `.gitignore` excludes `*.pdf`).
- Project guide for Claude: `.claude/skills/pdf-converter/SKILL.md` (git-ignored, local only).

### Tools (all working on the live site)

| Tool | Notes |
|---|---|
| PDF to Word | pdf2json + docx. Max 80 pages, one at a time. |
| PDF to PowerPoint | One image slide per page, page text in notes. Max 100 pages. |
| PDF to JPG | One .jpg or a .zip. Max 100 pages. |
| JPG to PDF | JPG/PNG, up to 20, one A4 page each, EXIF rotation handled. |
| Word to PDF | `.docx`/`.doc` via LibreOffice, one at a time, 90 s timeout. |
| Merge PDFs | 2 to 20 files. |
| Compress PDF | Recommended or Strong; never returns a bigger file. |
| AI resume check | Review, chat, improved Word file. 20 AI requests/hour/IP. |

PDF to Excel was **removed** (and `exceljs` uninstalled).

## 2. What has been done (in order)

1. Deployed to Render (Docker, free plan), env vars `GEMINI_API_KEY` and `TRUST_PROXY=1`, health check `/api/health`.
2. Fixed the Review button spacing on the resume page.
3. Added **JPG to PDF** and **Word to PDF** (Dockerfile now installs LibreOffice). Found and fixed a pdf-lib bug with small file Buffers.
4. Removed **PDF to Excel**.
5. Fixed the git author email: all commits rewritten to `251993530+rahulbhan322-sys@users.noreply.github.com` and force-pushed. The repo-local git config uses it; the **global** git config still has the old Gmail address.
6. Added the **MIT license** (copyright 2026 Rahul Bhan).
7. Renamed the site to **PDF Toolbox** (logo, title, description, Open Graph tags, README).
8. Fixed a **heap out-of-memory crash** in PDF to Word (a friend's 1.8 MB PDF): merged same-style text runs, freed page data early, one conversion at a time, 80-page cap, `--max-old-space-size=384` in the Dockerfile. The friend confirmed it works.
8b. (8 Dec 2026) Live big-file test: normal 75-page PDF to Word, 100-page PDF to JPG and PowerPoint, and a 150-chapter Word to PDF all passed. A synthetic dense 80-page PDF (every word its own style) crashed the live server (502 for about a minute). Fix: PDF to Word now runs in a worker thread with a 192 MB old-space cap and 8 MB young generation, which gives such a file a polite 413 locally. BUT the live site still returned 502 for the dense 80-page file right after the first worker push (the deploy may not have been live yet, or Render's 512 MB total was hit by native memory that no heap cap controls), so this is NOT yet confirmed on the live site. Not covered: native memory over Render's 512 MB, Merge/Compress near 50 MB, image-heavy files, many users at once.
9. Wrote the **system design PDF** (`docs/PDF-Toolbox-System-Design.pdf`).
10. Built **SEO pages**: every tool has its own address (`/pdf-to-word`, `/pdf-to-powerpoint`, `/pdf-to-jpg`, `/jpg-to-pdf`, `/word-to-pdf`, `/merge-pdf`, `/compress-pdf`, `/resume-check`, `/privacy`) with its own title, description, canonical link and how-to text; server-side title injection; unknown paths return a real 404; `/sitemap.xml` and `/robots.txt`; footer links to every tool. Titles live in two places: `backend/src/seo.ts` and `frontend/src/pages.ts` (keep in step).
11. Bought **pdftoolbox.in** on Hostinger (India, paid with UPI; renewal about Rs 900/year, check the exact figure).
12. Connected the domain: in Hostinger DNS added **A `@` -> 216.24.57.1** and **CNAME `www` -> pdfile-wtr4.onrender.com**; deleted Hostinger's default parking A record and old `www` CNAME; kept the MX and TXT (SPF, DMARC) records. In Render, **both domains show Verified and Certificate Issued**.
13. Checked live: `/`, `/jpg-to-pdf`, `/sitemap.xml`, `/robots.txt` return 200 on `https://pdftoolbox.in`, and `www` redirects.

Checks that pass locally: backend typecheck, 52 tests, frontend typecheck, ESLint and build.

## 3. Next steps (in priority order)

1. **Render: add env var `SITE_URL=https://pdftoolbox.in`** (service **PDFile**, Environment, no trailing slash), save and let it redeploy. Then confirm `https://pdftoolbox.in/sitemap.xml` links all start with `https://pdftoolbox.in/`. (Status when this file was written: told to do it, not yet confirmed.)
2. **Google Search Console**: add a **Domain** property for `pdftoolbox.in`, add the TXT record Google shows in Hostinger DNS (keep the existing SPF TXT, add a second TXT on `@`), verify, then submit `sitemap.xml`. Also add the site to **Bing Webmaster Tools**.
3. **Test on the live site** (not all verified there yet): every tool once, one large PDF to Word (near the 80-page limit) and one large Word file to PDF, to see whether Render's 512 MB limit holds.
4. **Switch to a paid Gemini key** before real traffic. The free tier has low limits and Google may use prompts to improve its products. Update the privacy page if the key type changes.
5. **Global git email**: optionally run `git config --global user.email "251993530+rahulbhan322-sys@users.noreply.github.com"`. In GitHub email settings, turn on "Block command line pushes that expose my email".
6. **Housekeeping**: update `render.yaml` and `.github/workflows/ci.yml` names from `pdf-converter` to `pdf-toolbox` (cosmetic); keep the old `onrender.com` subdomain enabled.
7. **Later, only after some traffic**: Google **AdSense** (AdMob is for mobile apps, not websites). Needs the custom domain (done), a privacy page that covers ads and cookies, and a consent banner for EU/UK visitors. Keep ads away from the upload box and download button.
8. **Ideas**: reorder pictures in JPG to PDF, split and rotate PDF, OCR for scanned PDFs, tables to Excel (removed for now), a paid Render plan or Hugging Face Spaces (16 GB) if 512 MB is too little.

## 4. Things to remember

- **Windows 11, PowerShell**; the Bash tool (Git Bash) also works. Repo path: `C:\Users\rahul\pdf-converter`.
- `gh` and Docker are **not installed** locally; CI builds the Docker image. LibreOffice **is** installed locally (so Word to PDF tests run).
- The user commits and pushes **only when asked**, usually with "Commit the working tree changes with a sensible message" then "push it". Commit messages end with the `Co-Authored-By` line the harness gives.
- The user is in India (UPI payments, rupees) and prefers simple, step-by-step instructions with exact button names. They do payments and account actions themselves.
- Render's `onrender.com` address cannot be renamed after creation (an earlier wrong claim was corrected). The service is displayed as **PDFile** in the dashboard.
- Never put the Gemini key in a tracked file. `tsx watch` does not reload `.env`.
- `soffice --version` hangs on Windows; detect LibreOffice by file or PATH.
- pdf-lib ignores a Buffer's byte offset; copy to `new Uint8Array(buf)` first.
- Local scratch files used to build the design PDF live in the Claude scratchpad, not in the repo.

## 5. Prompt to paste into a fresh session

```
I'm continuing work on PDF Toolbox, a free PDF tools website I built with you.
Folder: C:\Users\rahul\pdf-converter. Please first read docs/CHECKPOINT.md and the
project skill (pdf-converter), then tell me in 5 lines what the project is and
where we stand, before doing anything.

Context: it is live at https://pdftoolbox.in (Render free plan, Docker, custom
domain from Hostinger, verified with HTTPS). Latest pushed commit is 5c13743.
Next steps are in section 3 of the checkpoint: add SITE_URL in Render, set up
Google Search Console and submit the sitemap, test big files on the live site,
move to a paid Gemini key, and later apply for AdSense.

How I like to work: explain steps simply with exact button names (I'm in India
and pay by UPI); don't commit or push until I ask; I do payments and account
actions myself; check things before claiming they work, and tell me plainly when
something is unverified. Start by asking me what I want to do first.
```
