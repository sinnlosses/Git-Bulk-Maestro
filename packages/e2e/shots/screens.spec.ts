import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { expect, test } from "../src/fixtures"
import { previewBranches, previewTags } from "../src/steps"
import { TARGETS } from "../src/targets"

type Screen = {
  name: string
  path: string
  prepare: (page: Page) => Promise<void>
}

const SCREENS: readonly Screen[] = [
  {
    name: "dashboard",
    path: "/",
    prepare: (page) => expect(page.getByText("12 リポジトリ")).toBeVisible(),
  },
  { name: "tag", path: "/tag", prepare: previewTags },
  { name: "branch", path: "/branch", prepare: previewBranches },
  {
    name: "connection",
    path: "/connection",
    prepare: (page) =>
      expect(page.getByLabel("ホスト URL")).toHaveValue(TARGETS.github.host),
  },
]

const SCHEMES = ["light", "dark"] as const
const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const

test.use({ connected: true })

for (const colorScheme of SCHEMES) {
  for (const size of SIZES) {
    test.describe(`${colorScheme} ${size.width}x${size.height}`, () => {
      test.use({ colorScheme, viewport: size })

      for (const screen of SCREENS) {
        test(screen.name, async ({ page }) => {
          await page.goto(screen.path)
          await screen.prepare(page)
          await page.evaluate(() => document.fonts.ready)
          const scrollHeight = await page.evaluate(
            () => document.documentElement.scrollHeight,
          )
          await page.setViewportSize({
            width: size.width,
            height: Math.max(scrollHeight, size.height),
          })
          await page.screenshot({
            path: fileURLToPath(
              new URL(
                `../screenshots/${screen.name}-${colorScheme}-${size.width}x${size.height}.png`,
                import.meta.url,
              ),
            ),
            animations: "disabled",
          })
        })
      }
    })
  }
}
