import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Unit and component tests (docs/conventions/testing.md).
// Async Server Components are not supported by Vitest: cover them with Playwright (e2e/).
export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
