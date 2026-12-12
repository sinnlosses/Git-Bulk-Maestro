import { expect, test } from "../src/fixtures"
import {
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
