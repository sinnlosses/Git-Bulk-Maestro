import { expect, test } from "../src/fixtures"
import {
  chooseNamespace,
  connectThroughScreen,
  executeAndWait,
  previewBranches,
  previewTags,
} from "../src/steps"
import { adapterFor, ref, TARGETS } from "../src/targets"

test("接続設定からブランチ作成まで、画面の操作だけで到達する", async ({
  page,
  target,
}) => {
  await connectThroughScreen(page, target)

  await page.getByRole("link", { name: "ダッシュボード", exact: true }).click()
  await expect(
    page.getByRole("heading", { level: 1, name: "ダッシュボード" }),
  ).toBeVisible()
  await chooseNamespace(page, target, "acme-platform")
  await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("columnheader", {
      name: TARGETS[target].changeRequestColumn,
    }),
  ).toBeVisible()

  await page.getByRole("link", { name: "タグ作成", exact: true }).click()
  await previewTags(page)
  await executeAndWait(page, "8 件にタグを作成", "タグ作成が完了")

  await page.getByRole("link", { name: "ブランチ作成", exact: true }).click()
  await previewBranches(page)
  await executeAndWait(page, "10 件にブランチを作成", "ブランチ作成が完了")

  const branch = await adapterFor(target).findBranch(
    ref("billing-api"),
    "release/2026-07",
  )
  expect(branch?.name).toBe("release/2026-07")
})
