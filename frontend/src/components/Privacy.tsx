const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

function Privacy() {
  return (
    <main className="doc">
      <h1>Privacy and terms</h1>

      <p className="sub">
        The short version: your files are used to do the job you asked for,
        then deleted.
      </p>

      <section className="card prose">
        <h2>Your files</h2>
        <p>
          PDFs you upload are processed on our server and deleted as soon as
          the download finishes or the request ends. Any file left behind by a
          crash is removed within an hour. We do not keep copies, and we do
          not read your files. Scanned PDFs are read with text recognition
          (OCR) on our own server, and the pictures of your pages are not sent
          to anyone.
        </p>

        <h2>Resume check (AI)</h2>
        <p>
          To review your resume, the text of your PDF is sent to an AI service:
          Groq, or Google's Gemini if Groq is busy. The provider that receives
          it processes it under its own terms and privacy policy. We do not store your resume, the review, or your chat
          on our side. If you are not comfortable with that, use the converter tools
          instead, which do not use AI.
        </p>
        <p>
          If you paste a job description to tailor your resume, that text goes
          to the same AI service and is not stored either. AI suggestions can be wrong. Read every change before you send a
          resume, and fill in any placeholders such as [X%] with your real
          numbers.
        </p>

        <h2>What we collect</h2>
        <p>
          There are no accounts and we do not set tracking cookies. Our hosting
          provider and our rate limiter see your IP address and basic request
          details, which is how we stop one visitor from overloading the
          service.
        </p>

        <h2>Using the service</h2>
        <p>
          The service is provided as it is, without guarantees. Do not upload
          files you do not have the right to use. Conversions of complex
          documents may not match the original exactly, so check the result.
        </p>

        {CONTACT_EMAIL && (
          <>
            <h2>Contact</h2>
            <p>
              Questions or requests:{" "}
              <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </p>
          </>
        )}
      </section>
    </main>
  );
}

export { Privacy };
