import { expect, test } from "../src/fixtures"
import { connectThroughScreen } from "../src/steps"
import { TARGETS } from "../src/targets"

test("接続設定の画面から接続テストに成功し、保存できる", async ({
  page,
  target,
}) => {
  await connectThroughScreen(page, target)

  const alert = page
    .getByRole("alert")
    .filter({ hasText: "接続に成功しました" })
  await expect(alert).toContainText("demo-user")
  await expect(alert).toContainText(TARGETS[target].scopes)
  await expect(alert).toContainText("2027-12-31T00:00:00.000Z")
  await expect(
    page.getByRole("combobox", { name: TARGETS[target].namespaceLabel }),
  ).toBeVisible()
})

test("保存した接続が、再読み込みの後も接続設定のフォームに表示される", async ({
  page,
  target,
}) => {
  await connectThroughScreen(page, target)
  await page.reload()

  await expect(page.getByLabel("ホスト URL")).toHaveValue(TARGETS[target].host)
  await expect(
    page.getByRole("radio", { name: TARGETS[target].platformRadio }),
  ).toBeChecked()
  await expect(page.getByRole("button", { name: "保存する" })).toBeEnabled()
})
