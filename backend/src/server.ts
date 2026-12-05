import fs from "fs";
import path from "path";
import { createApp } from "./app.js";
import { outputDirectory, uploadDirectory } from "./routes/conversionRoutes.js";

const PORT = Number(process.env.PORT) || 5000;
const STALE_AFTER_MS = 60 * 60 * 1000;

/** Removes temp files left behind by crashed or interrupted requests. */
function sweepStaleFiles(): void {
  for (const dir of [uploadDirectory, outputDirectory]) {
    for (const name of fs.readdirSync(dir)) {
      if (name === ".gitkeep") continue;
      const file = path.join(dir, name);
      try {
        if (Date.now() - fs.statSync(file).mtimeMs > STALE_AFTER_MS) {
          fs.unlinkSync(file);
        }
      } catch {
        // File vanished or is in use; try again next sweep.
      }
    }
  }
}

sweepStaleFiles();
setInterval(sweepStaleFiles, STALE_AFTER_MS).unref();

// In production the built site lives next to the backend folder.
const staticDir = path.resolve(process.env.FRONTEND_DIR ?? "../frontend/dist");

createApp({ staticDir }).listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
