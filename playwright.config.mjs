import { defineConfig, devices } from "@playwright/test";

const PORT = "8123";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  outputDir: "artifacts",
  use: { baseURL: `http://localhost:${PORT}`, screenshot: "on" },
  webServer: {
    command: "npm start",
    env: { PORT },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "movil", use: { ...devices["Pixel 7"] } },
  ],
});
