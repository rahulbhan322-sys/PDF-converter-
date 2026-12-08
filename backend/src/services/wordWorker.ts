import { parentPort, workerData } from "worker_threads";

import { ConversionError } from "../errors.js";
import { convertPdfToWordInProcess } from "./conversionService.js";
import type { WordWorkerResult } from "./wordWorkerClient.js";

// Runs inside a worker thread started by wordWorkerClient.ts.
const { inputPdfPath, outputDirectory } = workerData as {
  inputPdfPath: string;
  outputDirectory: string;
};

let result: WordWorkerResult;
try {
  result = { ok: true, outputPath: await convertPdfToWordInProcess(inputPdfPath, outputDirectory) };
} catch (error) {
  result =
    error instanceof ConversionError
      ? { ok: false, message: error.message, status: error.status }
      : { ok: false, message: error instanceof Error ? error.message : "Conversion failed." };
}
parentPort?.postMessage(result);
