import { CONTROL_PREFIX } from "@git-conductor/fake-platform"
import type { PlaywrightTestConfig } from "@playwright/test"
import { FAKE_PLATFORM_ORIGIN, FAKE_PLATFORM_PORT, WEB_ORIGIN } from "./origins"

export const WEB_SERVERS: NonNullable<PlaywrightTestConfig["webServer"]> = [
  {
    command: "node_modules/.bin/tsx ../fake-platform/src/main.ts",
    env: { FAKE_PLATFORM_PORT: String(FAKE_PLATFORM_PORT) },
    url: `${FAKE_PLATFORM_ORIGIN}${CONTROL_PREFIX}/repositories`,
    reuseExistingServer: false,
  },
  {
    command: "node_modules/.bin/tsx src/static-server.ts",
    url: `${WEB_ORIGIN}/`,
    reuseExistingServer: false,
  },
]
