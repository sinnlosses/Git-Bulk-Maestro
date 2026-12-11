import type { Page } from "@playwright/test"
import { expect, test } from "../src/fixtures"
import { FAKE_PLATFORM_ORIGIN } from "../src/origins"
import { previewTags } from "../src/steps"

test.use({ connected: true })

const NARROW = { width: 390, height: 844 }
const WIDE = { width: 1440, height: 900 }
const SETTLED_BOTTOM_GAP_WITH_EXECUTE_BAR = 96

async function startTagRun(page: Page): Promise<void> {
  await page.goto("/tag")
  await previewTags(page)
}

function progressOf(page: Page) {
  return page.getByRole("region", { name: "実行の進行状況" })
}

async function waitForAnimationsToFinish(page: Page): Promise<void> {
  await progressOf(page).evaluate((element) =>
    Promise.allSettled(
      element
        .getAnimations()
        .filter((a) =>
          Number.isFinite(a.effect?.getComputedTiming().endTime ?? 0),
        )
        .map((a) => a.finished),
    ),
  )
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

async function expectInsideViewport(page: Page): Promise<void> {
  const viewportWidth = page.viewportSize()?.width ?? 0
  const progress = progressOf(page)
  const buttons = progress.getByRole("button")
  const count = await buttons.count()
  expect(count).toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    const box = await buttons.nth(i).boundingBox()
    expect(box).not.toBeNull()
    expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(
      viewportWidth,
    )
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0)
  }
}

test.describe("狭い画面", () => {
  test.use({ viewport: NARROW })

  test("走っている間の進行状況が横にはみ出さない", async ({ page }) => {
    await startTagRun(page)
    await page.route(`${FAKE_PLATFORM_ORIGIN}/**`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await route.continue()
    })
    await page.getByRole("button", { name: "8 件にタグを作成" }).click()

    const progress = progressOf(page)
    await expect(progress).toContainText("実行中")
    await waitForAnimationsToFinish(page)
    const box = await progress.boundingBox()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(NARROW.width)
    await expectNoHorizontalOverflow(page)
    await expect(progress).toContainText("タグ作成が完了")
  })

  test("完了後の操作が画面の幅に収まり、ページの末尾に重ならない", async ({
    page,
  }) => {
    await startTagRun(page)
    await page.getByRole("button", { name: "8 件にタグを作成" }).click()
    const progress = progressOf(page)
    await expect(progress).toContainText("タグ作成が完了")
    await waitForAnimationsToFinish(page)

    await expect(
      progress.getByRole("button", { name: "リポジトリごとの結果" }),
    ).toBeVisible()
    await expect(
      progress.getByRole("button", { name: /^失敗分のみ再実行/ }),
    ).toBeVisible()
    await expect(
      progress.getByRole("button", { name: "実行結果を閉じる" }),
    ).toBeVisible()
    await expectInsideViewport(page)
    await expectNoHorizontalOverflow(page)

    const previous = page.getByRole("region", { name: "前回の実行" })
    for (const open of [false, true]) {
      if (open) {
        await progress
          .getByRole("button", { name: "リポジトリごとの結果" })
          .click()
        await expect(progress.getByRole("list")).toBeVisible()
        await expectInsideViewport(page)
      }
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      )
      const previousBox = await previous.boundingBox()
      const progressBox = await progress.boundingBox()
      expect(previousBox).not.toBeNull()
      expect(progressBox).not.toBeNull()
      expect(
        (previousBox?.y ?? 0) + (previousBox?.height ?? 0),
      ).toBeLessThanOrEqual(progressBox?.y ?? 0)
      await expectNoHorizontalOverflow(page)
    }
  })
})

test.describe("広い画面", () => {
  test.use({ viewport: WIDE })

  test("進行状況の幅と右下からの位置が変わらない", async ({ page }) => {
    await startTagRun(page)
    await page.getByRole("button", { name: "8 件にタグを作成" }).click()
    const progress = progressOf(page)
    await expect(progress).toContainText("タグ作成が完了")
    await waitForAnimationsToFinish(page)

    const box = await progress.boundingBox()
    expect(box?.width).toBe(416)
    expect(WIDE.width - ((box?.x ?? 0) + (box?.width ?? 0))).toBe(24)
    expect(WIDE.height - ((box?.y ?? 0) + (box?.height ?? 0))).toBe(
      SETTLED_BOTTOM_GAP_WITH_EXECUTE_BAR,
    )
  })
})
