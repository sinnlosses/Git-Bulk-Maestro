import { expect, test } from "../src/fixtures"
import {
  deselectRepository,
  executeAndWait,
  expectExcluded,
  previewBranches,
  previewCounts,
  repositoryRow,
} from "../src/steps"
import { adapterFor, ref } from "../src/targets"

test.use({ connected: true })

const BRANCH = "release/2026-07"

test.beforeEach(async ({ page }) => {
  await page.goto("/branch")
  await previewBranches(page)
})

test("同名のブランチがある・元ブランチが無いリポジトリを対象外にする", async ({
  page,
}) => {
  await expect(previewCounts(page)).toHaveText(["10", "2"])
  await expectExcluded(
    repositoryRow(page, "admin-portal"),
    `同名のブランチがあります: ${BRANCH}`,
  )
  await expectExcluded(
    repositoryRow(page, "legacy-importer"),
    "元ブランチがありません: main",
  )
})

test("プレビュー前に、選択中のリポジトリのブランチの在りかが並び、選択に追従する", async ({
  page,
}) => {
  await page.goto("/branch")
  const list = page.getByRole("region", { name: "プレビュー" })
  await expect(
    list.getByRole("columnheader", { name: "ある件数" }),
  ).toBeVisible()
  await expect(list.getByRole("row", { name: /^main 11 \/ 12$/ })).toBeVisible()

  await deselectRepository(page, "legacy-importer")

  await expect(list.getByRole("row", { name: /^main 11 \/ 11$/ })).toBeVisible()
  await expect(
    list.getByRole("button", { name: "main", exact: true }),
  ).toHaveCount(0)
})

test("ブランチ名の絞り込みで、大文字で打っても行が絞れる", async ({ page }) => {
  await page.goto("/branch")
  const list = page.getByRole("region", { name: "プレビュー" })
  await expect(list.getByRole("row", { name: /^main / })).toBeVisible()

  await list.getByLabel("ブランチ名で絞り込み").fill("RELEASE/2026-08")

  await expect(
    list.getByRole("row", { name: /^release\/2026-08 / }),
  ).toBeVisible()
  await expect(list.getByRole("row", { name: /^main / })).toHaveCount(0)
})

test("一部にしか無いブランチの行を開くと、無いリポジトリの名前が出る", async ({
  page,
}) => {
  await page.goto("/branch")
  const list = page.getByRole("region", { name: "プレビュー" })

  await list.getByRole("button", { name: "main", exact: true }).click()

  await expect(list).toContainText("このブランチが無いリポジトリ")
  await expect(list).toContainText("legacy-importer")
})

test("実行して成功したあと、画面を移って戻ると、作成したブランチが在りかの一覧に出る", async ({
  page,
}) => {
  await page.goto("/branch")
  const list = page.getByRole("region", { name: "プレビュー" })
  await expect(
    list.getByRole("row", { name: /^release\/2026-07 / }),
  ).toHaveCount(1)
  await expect(
    list.getByRole("row", { name: /^release\/2026-07 1 \/ 12$/ }),
  ).toBeVisible()

  await previewBranches(page)
  await executeAndWait(page, "10 件にブランチを作成", "ブランチ作成が完了")

  await page.getByRole("link", { name: "ダッシュボード", exact: true }).click()
  await page.getByRole("link", { name: "ブランチ作成", exact: true }).click()

  await expect(
    page
      .getByRole("region", { name: "プレビュー" })
      .getByRole("row", { name: /^release\/2026-07 10 \/ 12$/ }),
  ).toBeVisible()
})

test("実行すると、偽プラットフォームにブランチが作成される", async ({
  page,
  target,
}) => {
  const adapter = adapterFor(target)
  expect(await adapter.findBranch(ref("billing-api"), BRANCH)).toBeUndefined()

  const progress = await executeAndWait(
    page,
    "10 件にブランチを作成",
    "ブランチ作成が完了",
  )
  await expect(progress).toContainText("成功 9 件")
  await expect(progress).toContainText("失敗 1 件")
  await expect(repositoryRow(page, "payment-gateway")).toContainText("失敗")
  await expect(repositoryRow(page, "payment-gateway")).toContainText(
    "ブランチを作成する権限がありません",
  )
  await expect(repositoryRow(page, "billing-api")).toContainText("作成済み")

  for (const name of ["billing-api", "mobile-bff"]) {
    expect((await adapter.findBranch(ref(name), BRANCH))?.name).toBe(BRANCH)
  }
  for (const name of ["payment-gateway", "legacy-importer"]) {
    expect(await adapter.findBranch(ref(name), BRANCH)).toBeUndefined()
  }
})
