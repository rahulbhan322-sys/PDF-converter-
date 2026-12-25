/**
 * Questions and answers shown on each tool page, and written into the page
 * HTML as FAQ data for search engines.
 *
 * This file exists twice, byte for byte: backend/src/faq.ts and
 * frontend/src/faq.ts. A test fails if the two differ, so edit one and copy it
 * over the other.
 */
export const FAQ: Record<string, Array<[string, string]>> = {
  "/pdf-to-word": [
    [
      "How do I convert a PDF to Word for free?",
      "Drop your PDF into the box, press Convert to Word, and download the .docx file. There is no sign-up, no watermark and no limit on how many files you convert.",
    ],
    [
      "Will the layout match the PDF exactly?",
      "Text, headings, bold and italic, and bullets are kept, but tables, multi-column pages and links are not rebuilt. It is built for documents like resumes, letters and reports.",
    ],
    [
      "Can I convert a scanned PDF to Word?",
      "Yes, up to 5 pages. A scanned PDF is a picture of text, so we read it with text recognition (OCR) and give you the words as plain paragraphs. A clear, straight scan works best.",
    ],
    [
      "Is my file stored?",
      "No. The file is processed and deleted as soon as the download finishes. See the privacy page for details.",
    ],
  ],
  "/pdf-to-powerpoint": [
    [
      "How do I turn a PDF into a PowerPoint?",
      "Drop in your PDF, press Convert to PowerPoint, and download the .pptx. Every PDF page becomes one slide.",
    ],
    [
      "Can I edit the text on the slides?",
      "Not directly, since each slide is a picture of the page. The page text is in the slide notes, so you can copy it into your own slides.",
    ],
    [
      "Is it free?",
      "Yes. There is no sign-up and your file is deleted right after the conversion.",
    ],
  ],
  "/pdf-to-jpg": [
    [
      "How do I save a PDF page as a JPG?",
      "Drop in your PDF, press Convert to JPG, and download the image. A one-page PDF gives a single .jpg.",
    ],
    [
      "Why did I get a ZIP file?",
      "A PDF with more than one page gives one image per page, so they are packed into a zip, numbered in page order. A one-page PDF gives a single JPG.",
    ],
    [
      "Are the images sharp enough to print?",
      "Pages are drawn at twice their normal size, which suits screens, slides and documents. Very large posters may need a dedicated tool.",
    ],
  ],
  "/jpg-to-pdf": [
    [
      "How do I merge JPG images into one PDF?",
      "Drop in all your pictures in the order you want the pages, press Create PDF, and download the result. Each picture becomes one page of a single PDF.",
    ],
    [
      "Can I put several pictures in one PDF?",
      "Yes. Add up to 20 pictures and each one becomes a page, in the order you added them.",
    ],
    [
      "Does it work with PNG and phone photos?",
      "Yes. JPG, JPEG and PNG all work, and photos taken on a phone are turned upright automatically.",
    ],
    [
      "Is it free, and are my pictures kept?",
      "It is free with no sign-up. Your pictures are deleted as soon as the PDF is ready.",
    ],
  ],
  "/word-to-pdf": [
    [
      "How do I convert Word to PDF for free?",
      "Drop in your .docx or .doc file, press Convert to PDF, and download the PDF. There is no sign-up and no watermark.",
    ],
    [
      "Will my fonts and layout stay the same?",
      "Usually, yes. If your document uses a font this server does not have, a similar font is used instead, which can shift line breaks slightly.",
    ],
    [
      "Does it work with old .doc files?",
      "Yes. Both .docx and older .doc files are accepted, up to 50 MB. Password-protected documents cannot be converted.",
    ],
  ],
  "/merge-pdf": [
    [
      "How do I combine PDF files into one?",
      "Drop in two or more PDFs in the order you want them, press Merge PDFs, and download the combined file.",
    ],
    [
      "Can I change the order of the pages?",
      "Pages follow the order you add the files. Remove a file with its x button and add it again to move it.",
    ],
    [
      "How many files can I merge?",
      "From 2 up to 20 files at once. Password-protected PDFs must be unlocked first.",
    ],
  ],
  "/compress-pdf": [
    [
      "How do I make a PDF smaller?",
      "Drop in your PDF, choose Recommended or Strong, and press Create smaller PDF. Large images are re-encoded and extra data is removed.",
    ],
    [
      "Will compressing hurt quality?",
      "Recommended keeps images looking good. Strong makes the smallest file but images look softer. Text stays sharp either way.",
    ],
    [
      "Why did my PDF not get smaller?",
      "Only photos and scanned images can be shrunk, so a text-only PDF may already be as small as it gets. If the result would not be smaller, you get the original back and are told so.",
    ],
  ],
};
