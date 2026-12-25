import type { ConversionType } from "./components/ConversionTools";
import type { View } from "./components/Headers";

/**
 * One entry per address on the site. The path, title and description are
 * repeated in backend/src/seo.ts (the server writes them into the HTML for
 * search engines). Keep the two in step.
 */
export type Page = {
  path: string;
  view: View;
  tool?: ConversionType;
  title: string;
  description: string;
  h1: string;
  intro: string;
  /** Short link text used in the "More tools" list. */
  label: string;
  steps?: string[];
  points?: string[];
  faq?: Array<[string, string]>;
};

export const PAGES: Page[] = [
  {
    path: "/",
    view: "convert",
    tool: "docx",
    title: "PDF Toolbox - PDF to Word, JPG to PDF, Merge & Compress",
    description:
      "Free online PDF tools: convert PDF to Word, PowerPoint and JPG, turn JPG and Word files into PDF, merge and compress PDFs, and get an AI resume check. No sign-up.",
    h1: "Change any PDF into what you need",
    intro: "Drop in a file, pick the format you want, and download the result. No sign-up.",
    label: "All tools",
  },
  {
    path: "/pdf-to-word",
    view: "convert",
    tool: "docx",
    title: "PDF to Word Converter - Free Online | PDF Toolbox",
    description:
      "Convert a PDF to an editable Word document online for free. Keeps headings, bold text and bullets. No sign-up, and your file is deleted right after.",
    h1: "PDF to Word converter",
    intro:
      "Turn a PDF into a Word document you can edit. Headings, bold and italic text, bullets and centered lines are rebuilt, and wrapped lines are joined back into paragraphs.",
    label: "PDF to Word",
    steps: [
      "Drop your PDF into the box, or click to browse.",
      "Make sure PDF to Word is selected, then press Convert to Word.",
      "Download the .docx file and open it in Word, Google Docs or LibreOffice.",
    ],
    points: [
      "Works best on resumes, letters and reports with selectable text.",
      "Handles PDFs of up to 80 pages and 50 MB.",
      "Scanned PDFs (pictures of text) are read with text recognition (OCR), up to 5 pages. You get the text as plain paragraphs, not the original layout.",
    ],
    faq: [
      [
        "Will the layout match the PDF exactly?",
        "Text, headings and bullets are kept, but tables, multi-column pages and links are not rebuilt. It is built for documents like resumes and letters.",
      ],
      [
        "Is my file stored?",
        "No. The file is processed and deleted as soon as the download finishes. See the privacy page for details.",
      ],
    ],
  },
  {
    path: "/pdf-to-powerpoint",
    view: "convert",
    tool: "pptx",
    title: "PDF to PowerPoint Converter - Free Online | PDF Toolbox",
    description:
      "Turn each PDF page into a PowerPoint slide. The page text is saved in the slide notes. Free, no sign-up.",
    h1: "PDF to PowerPoint converter",
    intro:
      "Make a .pptx with one slide per PDF page. Each slide shows the page exactly as it looks, and the page text is saved in the slide notes so you can copy it.",
    label: "PDF to PowerPoint",
    steps: [
      "Drop your PDF into the box.",
      "Select PDF to PowerPoint and press Convert to PowerPoint.",
      "Download the .pptx and open it in PowerPoint, Keynote or Google Slides.",
    ],
    points: [
      "Slides keep the original look because each page is an image.",
      "Because slides are images, the content on them is not editable.",
      "Up to 100 pages per file.",
    ],
    faq: [
      [
        "Can I edit the text on the slides?",
        "Not directly, since each slide is a picture of the page. The page text is in the slide notes, so you can copy it into your own slides.",
      ],
    ],
  },
  {
    path: "/pdf-to-jpg",
    view: "convert",
    tool: "jpg",
    title: "PDF to JPG Converter - Free Online | PDF Toolbox",
    description:
      "Convert PDF pages to JPG images online. One page gives a JPG, many pages give a ZIP. Free, no sign-up.",
    h1: "PDF to JPG converter",
    intro:
      "Save PDF pages as high-quality JPG images. A one-page PDF gives a single .jpg, and a longer PDF gives a .zip with one image per page.",
    label: "PDF to JPG",
    steps: [
      "Drop your PDF into the box.",
      "Select PDF to JPG and press Convert to JPG.",
      "Download the .jpg, or the .zip for a multi-page PDF.",
    ],
    points: [
      "Pages are drawn at twice their normal size for sharp images.",
      "Up to 100 pages per file.",
      "Page images are numbered in order inside the zip.",
    ],
    faq: [
      [
        "Why did I get a ZIP file?",
        "A PDF with more than one page gives one image per page, so they are packed into a zip. A one-page PDF gives a single JPG.",
      ],
    ],
  },
  {
    path: "/jpg-to-pdf",
    view: "convert",
    tool: "jpg2pdf",
    title: "JPG to PDF Converter - Combine Images Free | PDF Toolbox",
    description:
      "Turn JPG and PNG pictures into one PDF, one page per picture. Phone photos stay upright. Free, no sign-up.",
    h1: "JPG to PDF converter",
    intro:
      "Combine one or more JPG or PNG pictures into a single PDF. Each picture gets its own A4 page, turned sideways for wide pictures, in the order you add them.",
    label: "JPG to PDF",
    steps: [
      "Drop one or more pictures into the box, in the order you want the pages.",
      "Press Create PDF.",
      "Download the PDF.",
    ],
    points: [
      "Accepts JPG, JPEG and PNG, up to 20 pictures at a time.",
      "Photos taken on a phone are turned upright automatically.",
      "Each picture is scaled to fit its page with a small margin.",
    ],
    faq: [
      [
        "Can I put several pictures in one PDF?",
        "Yes. Add up to 20 pictures and each one becomes a page, in the order you added them.",
      ],
    ],
  },
  {
    path: "/word-to-pdf",
    view: "convert",
    tool: "word2pdf",
    title: "Word to PDF Converter - Free Online | PDF Toolbox",
    description:
      "Convert Word documents (.docx and .doc) to PDF online for free. The layout stays the same. No sign-up, and your file is deleted right after.",
    h1: "Word to PDF converter",
    intro:
      "Turn a Word document into a PDF that looks the same on every device. Works with .docx and older .doc files.",
    label: "Word to PDF",
    steps: [
      "Drop your Word file into the box.",
      "Press Convert to PDF.",
      "Download the PDF.",
    ],
    points: [
      "Accepts .docx and .doc files up to 50 MB.",
      "Conversion uses LibreOffice, so unusual fonts may be swapped for similar ones.",
      "Password-protected documents cannot be converted.",
    ],
    faq: [
      [
        "Will my fonts and layout stay the same?",
        "Usually, yes. If your document uses a font this server does not have, a similar font is used instead, which can shift line breaks slightly.",
      ],
    ],
  },
  {
    path: "/merge-pdf",
    view: "convert",
    tool: "merge",
    title: "Merge PDF - Combine PDF Files Free | PDF Toolbox",
    description:
      "Combine two or more PDF files into one, in the order you add them. Free, no sign-up, and your files are deleted right after.",
    h1: "Merge PDF files",
    intro:
      "Combine two or more PDFs into a single file. Pages stay in the order you add the files.",
    label: "Merge PDFs",
    steps: [
      "Drop in two or more PDFs, in the order you want them.",
      "Press Merge PDFs.",
      "Download the combined PDF.",
    ],
    points: [
      "Merge 2 to 20 files at once.",
      "Remove a file from the list with the x button before merging.",
      "Password-protected PDFs must be unlocked first.",
    ],
    faq: [
      [
        "Can I change the order of the pages?",
        "Pages follow the order you add the files. Remove a file and add it again to move it.",
      ],
    ],
  },
  {
    path: "/compress-pdf",
    view: "convert",
    tool: "compress",
    title: "Compress PDF - Make PDFs Smaller Free | PDF Toolbox",
    description:
      "Make a PDF smaller by shrinking its large images. Choose recommended or strong. Never returns a bigger file. Free, no sign-up.",
    h1: "Compress PDF",
    intro:
      "Reduce the size of a PDF by re-encoding its large images and removing metadata. Text stays sharp, and you never get a bigger file than you started with.",
    label: "Shrink size",
    steps: [
      "Drop your PDF into the box.",
      "Choose Recommended (good quality) or Strong (smallest file).",
      "Press Create smaller PDF and download it.",
    ],
    points: [
      "Works best on PDFs with photos or scanned images.",
      "Only JPEG images are shrunk, so text-only PDFs may not get smaller.",
      "If the result would not be smaller, you get the original back and are told so.",
    ],
    faq: [
      [
        "Will compressing hurt quality?",
        "Recommended keeps images looking good. Strong makes the smallest file but images look softer.",
      ],
    ],
  },
  {
    path: "/resume-check",
    view: "resume",
    title: "AI Resume Checker - Free Resume Review | PDF Toolbox",
    description:
      "Upload your resume PDF (scans work too) and get a score, mistakes to fix, stronger wording and an ATS-friendly rewrite. Tailor it to a job description. Free, no sign-up.",
    h1: "Fix your resume before you send it",
    intro:
      "Upload your resume and get a score, the mistakes to fix, stronger wording for weak lines, and a chat to work through the rest.",
    label: "Resume check",
  },
  {
    path: "/privacy",
    view: "privacy",
    title: "Privacy and Terms | PDF Toolbox",
    description:
      "How PDF Toolbox handles your files: processed on the server, deleted right after, never stored. What is sent to Google for the AI resume check.",
    h1: "Privacy and terms",
    intro: "",
    label: "Privacy",
  },
];

export function pageForPath(pathname: string): Page {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PAGES.find((p) => p.path === clean) ?? PAGES[0]!;
}

export function pathForTool(tool: ConversionType): string {
  return PAGES.find((p) => p.tool === tool && p.path !== "/")?.path ?? "/";
}
