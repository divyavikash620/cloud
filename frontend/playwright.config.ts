import { defineConfig } from "@playwright/test";
export default defineConfig({
  workers: 1,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:8080",
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
});
