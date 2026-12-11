import type { PlatformKind } from "@git-bulk-maestro/core"
import {
  CONTROL_PREFIX,
  FAKE_PLATFORM_TOKEN,
} from "@git-bulk-maestro/fake-platform"
import { test as base, expect } from "@playwright/test"
import { FAKE_PLATFORM_ORIGIN, WEB_ORIGIN } from "./origins"
import { TARGETS } from "./targets"

export type TargetOptions = {
  target: PlatformKind
  connected: boolean
}

// キーの定義元は packages/web/features/{connection,namespace}/types.ts。
// Web のソースは import できないので、値をここに写している。
const CONNECTION_STORAGE_KEY = "gbm:connection"
const NAMESPACE_STORAGE_KEY = "gbm:namespace"

type Fixtures = {
  resetFakePlatform: undefined
}

export const test = base.extend<TargetOptions & Fixtures>({
  target: ["github", { option: true }],
  connected: [false, { option: true }],

  storageState: async ({ target, connected }, use) => {
    if (!connected) {
      await use(undefined)
      return
    }
    await use({
      cookies: [],
      origins: [
        {
          origin: WEB_ORIGIN,
          localStorage: [
            {
              name: CONNECTION_STORAGE_KEY,
              value: JSON.stringify({
                kind: target,
                host: TARGETS[target].host,
                token: FAKE_PLATFORM_TOKEN,
              }),
            },
            {
              name: NAMESPACE_STORAGE_KEY,
              value: JSON.stringify({ path: "acme-platform" }),
            },
          ],
        },
      ],
    })
  },

  resetFakePlatform: [
    async ({ request }, use) => {
      const response = await request.post(
        `${FAKE_PLATFORM_ORIGIN}${CONTROL_PREFIX}/reset`,
      )
      expect(response.status()).toBe(204)
      await use(undefined)
    },
    { auto: true },
  ],
})

export { expect }
