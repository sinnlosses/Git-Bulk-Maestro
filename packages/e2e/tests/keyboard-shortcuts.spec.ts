import type { Page } from "@playwright/test"
import { expect, test } from "../src/fixtures"

test.use({ connected: true })

function paletteDialog(page: Page) {
  return page.getByRole("dialog", { name: "コマンドパレット" })
}

function sidebar(page: Page) {
  return page.locator('[data-slot="sidebar"]').first()
}

test("⌘K でコマンドパレットが開き、Control+K では開かない", async ({
  page,
}) => {
  await page.goto("/")

  await page.keyboard.press("Meta+K")
  await expect(paletteDialog(page)).toBeVisible()

  await page.keyboard.press("Escape")
  await expect(paletteDialog(page)).toBeHidden()

  await page.keyboard.press("Control+K")
  await expect(paletteDialog(page)).toBeHidden()
})

test("⌘B でサイドバーが開閉し、Control+B では開閉しない", async ({ page }) => {
  await page.goto("/")
  const initial = await sidebar(page).getAttribute("data-state")
  const toggled = initial === "expanded" ? "collapsed" : "expanded"

  await page.keyboard.press("Meta+b")
  await expect(sidebar(page)).toHaveAttribute("data-state", toggled)

  await page.keyboard.press("Control+b")
  await expect(sidebar(page)).toHaveAttribute("data-state", toggled)

  await page.keyboard.press("Meta+b")
  await expect(sidebar(page)).toHaveAttribute("data-state", initial ?? "")
})
