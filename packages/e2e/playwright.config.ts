import { defineConfig } from "@playwright/test"
import type { TargetOptions } from "./src/fixtures"
import { WEB_ORIGIN } from "./src/origins"
import { WEB_SERVERS } from "./src/web-servers"

// 2つの project が同一の偽プラットフォームの状態を共有するので、直列に実行する。
export default defineConfig<TargetOptions>({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL: WEB_ORIGIN },
  webServer: WEB_SERVERS,
  projects: [
    { name: "github", use: { target: "github" } },
    { name: "gitlab", use: { target: "gitlab" } },
  ],
})
