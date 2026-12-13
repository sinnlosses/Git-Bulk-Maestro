import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../src/fixtures"
import {
  closeSelectionPanel,
  deselectRepository,
  openSelectionPanel,
  previewCounts,
  repositoryRow,
  selectionPanel,
  targetPanel,
} from "../src/steps"

test.use({ connected: true })

test.beforeEach(async ({ page }) => {
  await page.goto("/tag")
  await expect(targetPanel(page)).toContainText("12 / 12 件")
})

async function setSelection(
  page: Page,
  change: (panel: Locator) => Promise<void>,
): Promise<void> {
  const panel = await openSelectionPanel(page)
  await change(panel)
  await closeSelectionPanel(page)
}

async function fillTagConditions(page: Page): Promise<void> {
  await page.getByLabel("対象ブランチ").fill("main")
  await page.getByLabel("タグ名のパターン").fill("v{next-patch}")
}

test("プレビューは選択したリポジトリだけを事前チェックし、選択外を末尾に畳む", async ({
  page,
}) => {
  await deselectRepository(page, "billing-api")
  await deselectRepository(page, "auth-service")

  const touched: string[] = []
  page.on("request", (request) => {
    if (/billing-api|auth-service/.test(request.url())) {
      touched.push(request.url())
    }
  })

  await fillTagConditions(page)
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: "7 件にタグを作成" }),
  ).toBeVisible()

  const preview = page.getByRole("region", { name: "プレビュー" })
  await expect(previewCounts(page)).toHaveText(["7", "3", "2"])
  await expect(preview).toContainText("選択外 2 件")
  await expect(preview).toContainText("acme-platform の選択 10 件のうち 7 件に")
  expect(touched).toEqual([])

  await preview.getByRole("button", { name: "選択外 2 件" }).click()
  await expect(repositoryRow(page, "billing-api")).toContainText("選択外")

  await preview.getByRole("button", { name: "対象の選択を変更" }).click()
  await expect(
    targetPanel(page).getByLabel("リポジトリ名で絞り込む"),
  ).toBeFocused()
})

test("広い幅では、固定パネルが Namespace の一覧を開いていても、「対象の選択を変更」はシートを開かず固定パネルの絞り込みへ移る", async ({
  page,
}) => {
  await deselectRepository(page, "billing-api")
  await fillTagConditions(page)
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  const preview = page.getByRole("region", { name: "プレビュー" })
  await expect(preview).toContainText("選択外 1 件")

  await targetPanel(page)
    .getByRole("button", { name: /を切り替える$/ })
    .click()
  await expect(
    targetPanel(page).getByLabel("リポジトリ名で絞り込む"),
  ).toHaveCount(0)

  await preview.getByRole("button", { name: "対象の選択を変更" }).click()
  await expect(
    targetPanel(page).getByLabel("リポジトリ名で絞り込む"),
  ).toBeFocused()
  await expect(selectionPanel(page)).toHaveCount(0)
})

test("プレビューの作成後に選択を変えると、内容を示す帯が出て、作り直すまで実行できない", async ({
  page,
}) => {
  await fillTagConditions(page)
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  const execute = page.getByRole("button", { name: "8 件にタグを作成" })
  await expect(execute).toBeEnabled()

  await deselectRepository(page, "billing-api")

  const preview = page.getByRole("region", { name: "プレビュー" })
  await expect(preview).toContainText(
    "選択が変わりました(除外 1 件: billing-api)。プレビューを作り直すまで実行できません。",
  )
  await expect(execute).toBeDisabled()

  await preview.getByRole("button", { name: "作り直す" }).click()
  await expect(
    page.getByRole("button", { name: "7 件にタグを作成" }),
  ).toBeEnabled()
  await expect(preview).not.toContainText("選択が変わりました")
})

test("プレビューの後に選択へ加えたリポジトリは「未取得」と表示する", async ({
  page,
}) => {
  await deselectRepository(page, "billing-api")
  await fillTagConditions(page)
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: "7 件にタグを作成" }),
  ).toBeVisible()

  await setSelection(page, async (panel) => {
    await panel.getByRole("checkbox", { name: /^billing-api( |$)/ }).check()
  })

  const preview = page.getByRole("region", { name: "プレビュー" })
  await expect(preview).toContainText("追加 1 件: billing-api")
  await expect(repositoryRow(page, "billing-api")).toContainText("未取得")
})

test("選択が0件のときはプレビューを作成できず、理由を表示する", async ({
  page,
}) => {
  await setSelection(page, async (panel) => {
    await panel.getByRole("button", { name: "すべて解除" }).click()
  })
  await fillTagConditions(page)

  await expect(
    page.getByRole("button", { name: "プレビューを作成" }),
  ).toBeDisabled()
  await expect(
    page.getByText("リポジトリが1件も選択されていません"),
  ).toBeVisible()
})
