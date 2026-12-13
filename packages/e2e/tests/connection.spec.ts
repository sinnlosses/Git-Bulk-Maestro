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
    page.getByRole("link", { name: new RegExp(TARGETS[target].host) }),
  ).toBeVisible()
})

test("プラットフォームを選ぶと、必要なスコープの目安にその種別の案内が出る", async ({
  page,
  target,
}) => {
  await page.goto("/connection")
  await page.getByRole("radio", { name: TARGETS[target].platformRadio }).check()

  const guide = page.locator("section").filter({
    has: page.getByRole("heading", { name: "必要なスコープの目安" }),
  })
  for (const term of TARGETS[target].scopeGuideTerms) {
    await expect(guide).toContainText(term)
  }
  for (const term of TARGETS[target].scopeGuideAbsent) {
    await expect(guide).not.toContainText(term)
  }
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
