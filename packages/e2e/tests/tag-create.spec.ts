import { expect, test } from "../src/fixtures"
import {
  deselectRepository,
  executeAndWait,
  expectExcluded,
  failTagRequests,
  holdTagRequests,
  previewCounts,
  previewTags,
  repositoryRow,
  retryFailed,
} from "../src/steps"
import { TARGETS } from "../src/targets"

test.use({ connected: true })

test.beforeEach(async ({ page }) => {
  await page.goto("/tag")
  await previewTags(page)
})

test("プレビューが対象と対象外を区別し、事前チェックの理由を表示する", async ({
  page,
}) => {
  await expect(previewCounts(page)).toHaveText(["8", "4"])
  for (const name of ["auth-service", "mobile-bff"]) {
    await expectExcluded(repositoryRow(page, name), "差分がありません")
  }
  for (const name of ["inventory-api", "report-batch"]) {
    await expectExcluded(repositoryRow(page, name), "自動採番できません")
  }
  await expect(repositoryRow(page, "legacy-importer")).toContainText("注意")
  await expect(repositoryRow(page, "billing-api")).toContainText("v1.1.1")
})

test("最新タグと、作成したタグが、プラットフォーム上のページへのリンクになる", async ({
  page,
  target,
}) => {
  const { refLinkPath } = TARGETS[target]
  const latest = repositoryRow(page, "billing-api").getByRole("link", {
    name: "v1.1.0",
  })
  await expect(latest).toHaveAttribute(
    "href",
    new RegExp(`${refLinkPath}v1\\.1\\.0$`),
  )
  await expect(latest).toHaveAttribute("target", "_blank")

  const progress = await executeAndWait(
    page,
    "8 件にタグを作成",
    "タグ作成が完了",
  )
  await progress.getByRole("button", { name: "リポジトリごとの結果" }).click()
  const created = progress.getByRole("link", { name: "v1.1.1" })
  await expect(created).toHaveAttribute(
    "href",
    new RegExp(`${refLinkPath}v1\\.1\\.1$`),
  )
})

test("プレビュー前に、選択中のリポジトリのデフォルトブランチと最新タグが並び、選択に追従する", async ({
  page,
  target,
}) => {
  await page.goto("/tag")
  const list = page.getByRole("region", { name: "プレビュー" })
  await expect(
    list.getByRole("columnheader", { name: "最新タグ" }),
  ).toBeVisible()
  const billing = repositoryRow(page, "billing-api")
  await expect(billing).toContainText("main")
  const latest = billing.getByRole("link", { name: "v1.1.0" })
  await expect(latest).toHaveAttribute(
    "href",
    new RegExp(`${TARGETS[target].refLinkPath}v1\\.1\\.0$`),
  )
  await expect(repositoryRow(page, "auth-service")).toContainText("v2.3.0")
  await expect(list).not.toContainText("選択外")

  await deselectRepository(page, "billing-api")

  await expect(repositoryRow(page, "billing-api")).toContainText("選択外 1 件")
})

test("最新タグの取得中は、その行の最新タグのセルだけが取得中になる", async ({
  page,
}) => {
  const release = await holdTagRequests(page, ["billing-api"])
  await page.goto("/tag")

  const billing = repositoryRow(page, "billing-api")
  await expect(billing.getByLabel("最新タグを取得中")).toBeVisible()
  await expect(billing).toContainText("main")
  await expect(repositoryRow(page, "auth-service")).toContainText("v2.3.0")

  release()
  await expect(billing).toContainText("v1.1.0")
})

test("最新タグの取得に失敗した行は、そのセルだけが理由を出す", async ({
  page,
}) => {
  await failTagRequests(page, "billing-api")
  await page.goto("/tag")

  const billing = repositoryRow(page, "billing-api")
  await expect(billing).toContainText("取得失敗")
  await expect(billing).toContainText("main")
  await expect(repositoryRow(page, "auth-service")).toContainText("v2.3.0")
})

test("実行して成功したあと、画面を移って戻ると、最新タグが作成したタグになる", async ({
  page,
}) => {
  await executeAndWait(page, "8 件にタグを作成", "タグ作成が完了")

  await page.getByRole("link", { name: "ダッシュボード", exact: true }).click()
  await page.getByRole("link", { name: "タグ作成", exact: true }).click()

  await expect(repositoryRow(page, "billing-api")).toContainText("v1.1.1")
  await expect(repositoryRow(page, "billing-api")).not.toContainText("v1.1.0")
})

test("実行すると、行ごとの結果と失敗の理由を表示する", async ({ page }) => {
  const progress = await executeAndWait(
    page,
    "8 件にタグを作成",
    "タグ作成が完了",
  )
  await expect(progress).toContainText("成功 6 件")
  await expect(progress).toContainText("失敗 2 件")
  await expect(repositoryRow(page, "billing-api")).toContainText("作成済み")
  await expect(repositoryRow(page, "payment-gateway")).toContainText("失敗")
  await expect(repositoryRow(page, "payment-gateway")).toContainText(
    "タグを作成する権限がありません(トークンの権限を確認してください)",
  )
  await expect(repositoryRow(page, "legacy-importer")).toContainText(
    "対象ブランチがありません: main",
  )
  await expect(
    page.getByRole("button", { name: "8 件にタグを作成" }),
  ).toBeDisabled()
})

test("失敗分のみを再実行できる", async ({ page }) => {
  await executeAndWait(page, "8 件にタグを作成", "タグ作成が完了")

  await retryFailed(page, 2)

  await expect(repositoryRow(page, "billing-api")).toContainText("作成済み")
  await expect(repositoryRow(page, "payment-gateway")).toContainText("失敗")
})
