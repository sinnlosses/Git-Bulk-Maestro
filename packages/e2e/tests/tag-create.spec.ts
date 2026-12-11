import { expect, test } from "../src/fixtures"
import { previewTags, repositoryRow } from "../src/steps"
import { TARGETS } from "../src/targets"

test.use({ connected: true })

test.beforeEach(async ({ page }) => {
  await page.goto("/tag")
  await previewTags(page)
})

test("プレビューが対象と対象外を区別し、事前チェックの理由を表示する", async ({
  page,
}) => {
  await expect(
    page.getByRole("region", { name: "プレビュー" }).getByRole("definition"),
  ).toHaveText(["8", "4"])
  for (const name of ["auth-service", "mobile-bff"]) {
    await expect(repositoryRow(page, name)).toContainText("対象外")
    await expect(repositoryRow(page, name)).toContainText("差分がありません")
  }
  for (const name of ["inventory-api", "report-batch"]) {
    await expect(repositoryRow(page, name)).toContainText("対象外")
    await expect(repositoryRow(page, name)).toContainText("自動採番できません")
  }
  await expect(repositoryRow(page, "legacy-importer")).toContainText("注意")
  await expect(repositoryRow(page, "billing-api")).toContainText("v1.1.1")
})

test("実行すると、行ごとの結果と失敗の理由を表示する", async ({
  page,
  target,
}) => {
  await page.getByRole("button", { name: "8 件にタグを作成" }).click()

  const progress = page.getByRole("region", { name: "実行の進行状況" })
  await expect(progress).toContainText("タグ作成が完了")
  await expect(progress).toContainText("成功 6 件")
  await expect(progress).toContainText("失敗 2 件")
  await expect(repositoryRow(page, "billing-api")).toContainText("作成済み")
  await expect(repositoryRow(page, "payment-gateway")).toContainText("失敗")
  await expect(repositoryRow(page, "payment-gateway")).toContainText(
    TARGETS[target].tagPermissionFailure,
  )
  await expect(repositoryRow(page, "legacy-importer")).toContainText(
    "対象ブランチがありません: main",
  )
  await expect(
    page.getByRole("button", { name: "8 件にタグを作成" }),
  ).toBeDisabled()
})

test("失敗分のみを再実行できる", async ({ page }) => {
  await page.getByRole("button", { name: "8 件にタグを作成" }).click()
  const progress = page.getByRole("region", { name: "実行の進行状況" })
  await expect(progress).toContainText("タグ作成が完了")

  await page.getByRole("button", { name: "失敗分のみ再実行(2 件)" }).click()

  await expect(progress).toContainText("成功 0 件")
  await expect(progress).toContainText("失敗 2 件")
  const previous = page.getByRole("region", { name: "前回の実行" })
  await expect(previous).toContainText("対象 2 件")
  await expect(previous).toContainText("成功 0 件")
  await expect(previous).toContainText("失敗 2 件")
  await expect(repositoryRow(page, "billing-api")).toContainText("作成済み")
  await expect(repositoryRow(page, "payment-gateway")).toContainText("失敗")
})
