import { expect, test } from "../src/fixtures"
import {
  connectThroughScreen,
  previewBranches,
  previewTags,
} from "../src/steps"
import { adapterFor, TARGETS } from "../src/targets"

test("接続設定からブランチ作成まで、画面の操作だけで到達する", async ({
  page,
  target,
}) => {
  await connectThroughScreen(page, target)

  await page
    .getByRole("combobox", { name: TARGETS[target].namespaceLabel })
    .click()
  await page.getByRole("option", { name: "acme-platform", exact: true }).click()

  await page.getByRole("link", { name: "ダッシュボード", exact: true }).click()
  await expect(page.getByText("12 リポジトリ")).toBeVisible()
  await expect(
    page.getByRole("columnheader", {
      name: TARGETS[target].changeRequestColumn,
    }),
  ).toBeVisible()

  const progress = page.getByRole("region", { name: "実行の進行状況" })

  await page.getByRole("link", { name: "タグ作成", exact: true }).click()
  await previewTags(page)
  await page.getByRole("button", { name: "8 件にタグを作成" }).click()
  await expect(progress).toContainText("タグ作成が完了")

  await page.getByRole("link", { name: "ブランチ作成", exact: true }).click()
  await previewBranches(page)
  await page.getByRole("button", { name: "10 件にブランチを作成" }).click()
  await expect(progress).toContainText("ブランチ作成が完了")

  const branch = await adapterFor(target).findBranch(
    { namespace: "acme-platform", name: "billing-api" },
    "release/2026-07",
  )
  expect(branch?.name).toBe("release/2026-07")
})
