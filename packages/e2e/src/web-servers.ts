import { CONTROL_PREFIX } from "@git-bulk-maestro/fake-platform"
import type { PlaywrightTestConfig } from "@playwright/test"
import { FAKE_PLATFORM_ORIGIN, FAKE_PLATFORM_PORT, WEB_ORIGIN } from "./origins"

export const WEB_SERVERS: NonNullable<PlaywrightTestConfig["webServer"]> = [
  {
    command: "pnpm --filter @git-bulk-maestro/fake-platform start",
    env: { FAKE_PLATFORM_PORT: String(FAKE_PLATFORM_PORT) },
    url: `${FAKE_PLATFORM_ORIGIN}${CONTROL_PREFIX}/repositories`,
    reuseExistingServer: false,
  },
  {
    command: "pnpm exec tsx src/static-server.ts",
    url: `${WEB_ORIGIN}/`,
    reuseExistingServer: false,
  },
]
