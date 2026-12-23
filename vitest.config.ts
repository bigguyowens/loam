import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(root, "src") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // These talk to a real database and race each other on purpose.
    // Running files in parallel would make the stock test meaningless.
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
