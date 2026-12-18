import { expect, test } from "../src/fixtures"
import {
  deselectRepository,
  executeAndWait,
  expectExcluded,
  previewChangeRequests,
  previewCounts,
  repositoryRow,
  retryFailed,
} from "../src/steps"
import { adapterFor, ref, TARGETS } from "../src/targets"

test.use({ connected: true })

const SOURCE = "release/2026-08"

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

test("プレビュー前に、選択中のリポジトリのデフォルトブランチが並び、選択に追従する", async ({
  page,
}) => {
  const list = page.getByRole("region", { name: "プレビュー" })
  await expect(
    list.getByRole("columnheader", { name: /^デフォルトブランチ/ }),
  ).toBeVisible()
  await expect(repositoryRow(page, "mobile-bff")).toContainText("develop")
  await expect(repositoryRow(page, "billing-api")).toContainText("main")
  await expect(list).not.toContainText("選択外")

  await deselectRepository(page, "billing-api")

  await expect(repositoryRow(page, "billing-api")).toContainText("選択外 1 件")

  await previewChangeRequests(page, { targets: 2 })
  await expect(
    list.getByRole("columnheader", { name: "事前チェック" }),
  ).toBeVisible()
})

test("プレビューが、差分の無い・ブランチの無い・既に提案のあるリポジトリを対象外にする", async ({
  page,
  target,
}) => {
  await previewChangeRequests(page)

  await expect(previewCounts(page)).toHaveText(["2", "10"])
  await expect(repositoryRow(page, "admin-portal")).toContainText("対象")
  await expect(repositoryRow(page, "admin-portal")).toContainText(SOURCE)
  await expect(repositoryRow(page, "admin-portal")).toContainText(
    `Merge ${SOURCE} into main`,
  )
  await expectExcluded(
    repositoryRow(page, "legacy-importer"),
    `ソースブランチがありません: ${SOURCE}`,
  )

  const existing = repositoryRow(page, "web-console")
  await expectExcluded(existing, "オープンな変更リクエストが既にあります: #1")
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

  await expectExcluded(
    repositoryRow(page, "admin-portal"),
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

  const progress = await executeAndWait(
    page,
    "2 件に変更リクエストを作成",
    "変更リクエスト作成が完了",
  )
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

  await executeAndWait(
    page,
    "2 件に変更リクエストを作成",
    "変更リクエスト作成が完了",
  )
  const found = await adapterFor(target).findOpenChangeRequest(
    ref("admin-portal"),
    SOURCE,
    "main",
  )
  expect(found).toMatchObject({ draft: true })
})

test("失敗分のみを再実行でき、前回の実行に残る", async ({ page }) => {
  await previewChangeRequests(page)
  await executeAndWait(
    page,
    "2 件に変更リクエストを作成",
    "変更リクエスト作成が完了",
  )

  await retryFailed(page, 1)

  await expect(repositoryRow(page, "admin-portal")).toContainText("作成済み")
  await expect(repositoryRow(page, "payment-gateway")).toContainText("失敗")
})
