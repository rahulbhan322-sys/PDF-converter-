import { execFile, spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { ConversionError } from "../errors.js";

const TIMEOUT_MS = 90_000;

export type WordKind = "docx" | "doc";

export function detectWord(buffer: Buffer): WordKind | null {
  if (buffer.length > 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    return "docx";
  }
  if (
    buffer.length > 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
  ) {
    return "doc";
  }
  return null;
}

function findSoffice(): string {
  if (process.env.SOFFICE_PATH) return process.env.SOFFICE_PATH;

  for (const candidate of [
    "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
    "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
    "/Applications/LibreOffice.app/Contents/MacOS/soffice",
  ]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return "soffice";
}

/** True when LibreOffice can be started on this machine. */
export function officeAvailable(): boolean {
  // Not `soffice --version`: on Windows that call can hang instead of exiting.
  const exe = findSoffice();
  if (path.isAbsolute(exe)) return fs.existsSync(exe);
  const lookup = process.platform === "win32" ? "where" : "which";
  return spawnSync(lookup, [exe], { windowsHide: true }).status === 0;
}

// LibreOffice is heavy: run one conversion at a time so a busy moment
// cannot use up the server's memory.
let queue: Promise<unknown> = Promise.resolve();

function runExclusive<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => {});
  return next;
}

function runSoffice(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      findSoffice(),
      args,
      { timeout: TIMEOUT_MS, windowsHide: true },
      (error) => (error ? reject(error) : resolve())
    );
  });
}

export async function convertWordToPdf(
  inputPath: string,
  outputDirectory: string,
  kind: WordKind
): Promise<string> {
  const outputDir = path.resolve(outputDirectory);
  fs.mkdirSync(outputDir, { recursive: true });

  return runExclusive(async () => {
    // LibreOffice decides the format from the extension, and each run gets its
    // own profile folder so runs never share state or lock files.
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "word2pdf-"));
    const source = path.join(workDir, `document.${kind}`);
    const profile = path.join(workDir, "profile");

    try {
      fs.copyFileSync(inputPath, source);

      try {
        await runSoffice([
          "--headless",
          "--norestore",
          "--nolockcheck",
          `-env:UserInstallation=file:///${profile.replace(/\\/g, "/").replace(/^\//, "")}`,
          "--convert-to",
          "pdf",
          "--outdir",
          workDir,
          source,
        ]);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT") {
          console.error("LibreOffice (soffice) was not found. Set SOFFICE_PATH or install it.");
          throw new ConversionError(
            "Word to PDF is not available on this server right now.",
            503
          );
        }
        console.error("LibreOffice failed:", error);
        throw new ConversionError(
          "This Word file could not be converted. It may be damaged or password-protected.",
          422
        );
      }

      const produced = path.join(workDir, "document.pdf");
      if (!fs.existsSync(produced)) {
        throw new ConversionError(
          "This Word file could not be converted. It may be damaged or password-protected.",
          422
        );
      }

      const outputPath = path.join(outputDir, `word-${Date.now()}.pdf`);
      fs.copyFileSync(produced, outputPath);
      return outputPath;
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });
}
