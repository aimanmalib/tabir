import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "cli/ujian/**/*.test.ts", "pengawal/ujian/**/*.test.ts", "papan/ujian/**/*.test.ts",
      "semak/ujian/**/*.test.ts", "ujian/integrasi/**/*.test.ts",
    ],
    environment: "node",
    passWithNoTests: true,
    testTimeout: 20000,
  },
});
