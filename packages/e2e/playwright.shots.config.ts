import { defineConfig } from "@playwright/test"
import type { TargetOptions } from "./src/fixtures"
import { WEB_ORIGIN } from "./src/origins"
import { WEB_SERVERS } from "./src/web-servers"

export default defineConfig<TargetOptions>({
  testDir: "./shots",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL: WEB_ORIGIN },
  webServer: WEB_SERVERS,
})
