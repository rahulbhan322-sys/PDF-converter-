import path from "path";
import { fileURLToPath } from "url";
import { Worker } from "worker_threads";

import { ConversionError } from "../errors.js";

/** What the worker sends back when it finishes. */
export type WordWorkerResult =
  | { ok: true; outputPath: string }
  | { ok: false; message: string; status?: number };

// Memory the worker may use before it is stopped. The server runs on a 512 MB
// machine, so this has to stay well below that. The small young generation
// matters most: with the default size a heavy PDF reached about 700 MB before
// the old-space cap ever tripped, which would have killed the whole server.
const DEFAULT_WORKER_HEAP_MB = 192;
const WORKER_YOUNG_GENERATION_MB = 8;

function workerHeapMb(): number {
  const value = Number(process.env.WORD_WORKER_HEAP_MB);
  return Number.isFinite(value) && value >= 32 ? value : DEFAULT_WORKER_HEAP_MB;
}

const TOO_COMPLEX_MESSAGE =
  "This PDF is too complex to convert here (it has too many separate text pieces and styles). Try converting fewer pages at a time.";

/** Runs the PDF to Word conversion in a worker thread with its own memory cap. */
export function runWordWorker(inputPdfPath: string, outputDirectory: string): Promise<string> {
  const here = fileURLToPath(import.meta.url);
  const extension = path.extname(here); // ".js" when built, ".ts" under tsx and tests
  const workerFile = path.join(path.dirname(here), `wordWorker${extension}`);

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const finish = (action: () => void) => {
      if (!settled) {
        settled = true;
        action();
      }
    };

    const worker = new Worker(workerFile, {
      workerData: { inputPdfPath, outputDirectory },
      resourceLimits: {
        maxOldGenerationSizeMb: workerHeapMb(),
        maxYoungGenerationSizeMb: WORKER_YOUNG_GENERATION_MB,
      },
      // Source files (dev and tests) need tsx to be understood by the worker.
      execArgv: extension === ".ts" ? [...process.execArgv, "--import", "tsx"] : process.execArgv,
    });

    worker.once("message", (result: WordWorkerResult) => {
      finish(() => {
        if (result.ok) resolve(result.outputPath);
        else if (result.status) reject(new ConversionError(result.message, result.status));
        else reject(new Error(result.message));
      });
    });

    worker.once("error", (error: NodeJS.ErrnoException) => {
      finish(() => {
        if (error.code === "ERR_WORKER_OUT_OF_MEMORY") {
          reject(new ConversionError(TOO_COMPLEX_MESSAGE, 413));
        } else {
          reject(error);
        }
      });
    });

    worker.once("exit", (code) => {
      finish(() => reject(new Error(`The Word conversion worker stopped unexpectedly (code ${code}).`)));
    });
  });
}
