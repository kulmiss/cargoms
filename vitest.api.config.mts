import { defineConfig } from "vitest/config";
import { fileURLToPath } from "url";

// API tests: they call the running TEST app (scripts/test-server.sh), one file at a time.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/api/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
