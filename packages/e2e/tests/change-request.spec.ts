import { expect, test } from "../src/fixtures"
import { previewChangeRequests, repositoryRow } from "../src/steps"
import { adapterFor, TARGETS } from "../src/targets"

test.use({ connected: true })

const SOURCE = "release/2026-08"

const ref = (name: string) => ({ namespace: "acme-platform", name })

test.beforeEach(async ({ page }) => {
  await page.goto("/change-request")
})

test("見出しとナビの項目が、接続中のプラットフォームの語になる", async ({
  page,
  target,
}) => {
  const operation = TARGETS[target].changeRequestOperation

  await expect(
    page.getByRole("heading", { level: 1, name: operation }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: operation, exact: true }),
  ).toBeVisible()
})

test("プレビューが、差分の無い・ブランチの無い・既に提案のあるリポジトリを対象外にする", async ({
  page,
  target,
}) => {
  await previewChangeRequests(page)

  await expect(
    page.getByRole("region", { name: "プレビュー" }).getByRole("definition"),
  ).toHaveText(["2", "10"])
  await expect(repositoryRow(page, "admin-portal")).toContainText("対象")
  await expect(repositoryRow(page, "admin-portal")).toContainText(SOURCE)
  await expect(repositoryRow(page, "admin-portal")).toContainText(
    `Merge ${SOURCE} into main`,
  )
  await expect(repositoryRow(page, "legacy-importer")).toContainText("対象外")
  await expect(repositoryRow(page, "legacy-importer")).toContainText(
    `ソースブランチがありません: ${SOURCE}`,
  )

  const existing = repositoryRow(page, "web-console")
  await expect(existing).toContainText("対象外")
  const link = existing
    .getByRole("link", { name: "オープンな変更リクエストが既にあります: #1" })
    .first()
  await expect(link).toHaveAttribute(
    "href",
    new RegExp(`${TARGETS[target].changeRequestPath}1$`),
  )
})

test("取り込み済みのブランチは、差分がないので対象外になる", async ({
  page,
}) => {
  await previewChangeRequests(page, { source: "release/2026-07", targets: 0 })

  await expect(repositoryRow(page, "admin-portal")).toContainText("対象外")
  await expect(repositoryRow(page, "admin-portal")).toContainText(
    "取り込む差分がありません: release/2026-07 → main",
  )
})

test("実行すると、番号とリンクを表示し、偽プラットフォームに変更リクエストが作られる", async ({
  page,
  target,
}) => {
  const adapter = adapterFor(target)
  expect(
    await adapter.findOpenChangeRequest(ref("admin-portal"), SOURCE, "main"),
  ).toBeUndefined()
  await previewChangeRequests(page)

  await page.getByRole("button", { name: "2 件に変更リクエストを作成" }).click()

  const progress = page.getByRole("region", { name: "実行の進行状況" })
  await expect(progress).toContainText("変更リクエスト作成が完了")
  await expect(progress).toContainText("成功 1 件")
  await expect(progress).toContainText("失敗 1 件")
  const created = repositoryRow(page, "admin-portal")
  await expect(created).toContainText("作成済み")
  await expect(
    created.getByRole("link", { name: "#1" }).first(),
  ).toHaveAttribute(
    "href",
    new RegExp(`${TARGETS[target].changeRequestPath}1$`),
  )
  await expect(repositoryRow(page, "payment-gateway")).toContainText(
    "変更リクエストを作成する権限がありません(トークンの権限を確認してください)",
  )

  const found = await adapter.findOpenChangeRequest(
    ref("admin-portal"),
    SOURCE,
    "main",
  )
  expect(found).toMatchObject({
    number: 1,
    title: `Merge ${SOURCE} into main`,
    draft: false,
  })
})

test("下書きとして作成できる", async ({ page, target }) => {
  await previewChangeRequests(page, { draft: true })

  await page.getByRole("button", { name: "2 件に変更リクエストを作成" }).click()

  await expect(
    page.getByRole("region", { name: "実行の進行状況" }),
  ).toContainText("変更リクエスト作成が完了")
  const found = await adapterFor(target).findOpenChangeRequest(
    ref("admin-portal"),
    SOURCE,
    "main",
  )
  expect(found).toMatchObject({ draft: true })
})

test("失敗分のみを再実行でき、前回の実行に残る", async ({ page }) => {
  await previewChangeRequests(page)
  await page.getByRole("button", { name: "2 件に変更リクエストを作成" }).click()
  const progress = page.getByRole("region", { name: "実行の進行状況" })
  await expect(progress).toContainText("変更リクエスト作成が完了")

  await page.getByRole("button", { name: "失敗分のみ再実行(1 件)" }).click()

  await expect(progress).toContainText("成功 0 件")
  await expect(progress).toContainText("失敗 1 件")
  const previous = page.getByRole("region", { name: "前回の実行" })
  await expect(previous).toContainText("対象 1 件")
  await expect(previous).toContainText("成功 0 件")
  await expect(previous).toContainText("失敗 1 件")
  await expect(repositoryRow(page, "admin-portal")).toContainText("作成済み")
  await expect(repositoryRow(page, "payment-gateway")).toContainText("失敗")
})
