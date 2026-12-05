import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Test files share the uploads/ and converted/ folders and check that
    // they are empty afterwards, so they must not run at the same time.
    fileParallelism: false,
  },
});
