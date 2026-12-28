import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // The randomised engine tests take seconds and slow down on a busy machine.
  test: { testTimeout: 20_000, include: ["src/**/*.test.{ts,tsx}"] },
});
