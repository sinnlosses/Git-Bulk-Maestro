import { expect, test } from "../src/fixtures"
import {
  chooseNamespace,
  closeSelectionPanel,
  openSelectionPanel,
  repositoryRow,
  searchRefs,
  searchResultRegion,
  submitSearch,
} from "../src/steps"
import { TARGETS } from "../src/targets"

test.use({ connected: true })

test.beforeEach(async ({ page }) => {
  await page.goto("/search")
})

test("見出しとナビの項目が出て、検索する前は案内を出す", async ({ page }) => {
  await expect(
    page.getByRole("heading", { level: 1, name: "ブランチ・タグ検索" }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "ブランチ・タグ検索", exact: true }),
  ).toHaveAttribute("href", "/search")
  await expect(searchResultRegion(page)).toContainText(
    "まだ検索結果がありません",
  )
})

test("部分一致で、一致ありと一致なしのリポジトリが混ざって出る", async ({
  page,
}) => {
  await searchRefs(page, "RELEASE")

  const region = searchResultRegion(page)
  await expect(region.getByRole("definition")).toHaveText(["3", "9"])

  const matched = repositoryRow(page, "web-console")
  await expect(matched).toContainText("一致あり")
  await expect(matched).toContainText("ブランチ")
  await expect(matched).toContainText("release/2026-08")
  const admin = repositoryRow(page, "admin-portal")
  await expect(admin).toContainText("release/2026-07")
  await expect(admin).toContainText("release/2026-08")

  await expect(repositoryRow(page, "billing-api")).toContainText("一致なし")
  await expect(repositoryRow(page, "inventory-api")).toContainText("一致なし")
})

test("種別を絞ると、もう一方の ref は一致しない", async ({ page }) => {
  await searchRefs(page, "v1.", { type: "ブランチ" })
  await expect(searchResultRegion(page).getByRole("definition")).toHaveText([
    "0",
    "12",
  ])
})

test("正規表現は名前の一部に一致すれば当たりで、大文字と小文字を区別する", async ({
  page,
}) => {
  await searchRefs(page, "^v1\\.", { mode: "regex", type: "タグ" })

  const region = searchResultRegion(page)
  await expect(region.getByRole("definition")).toHaveText(["6", "6"])
  const billing = repositoryRow(page, "billing-api")
  await expect(billing).toContainText("タグ")
  await expect(billing).toContainText("v1.1.0")
  await expect(billing).toContainText("v1.0.0")
  await expect(repositoryRow(page, "auth-service")).toContainText("一致なし")

  await page.getByLabel("検索語").fill("^V1\\.")
  await page.getByRole("button", { name: "検索", exact: true }).click()
  await expect(region.getByRole("definition")).toHaveText(["0", "12"])
})

test("不正な正規表現は、検索の前にエラーを出し、一覧の取得を送らない", async ({
  page,
}) => {
  const requested: string[] = []
  page.on("request", (request) => {
    const url = request.url()
    if (/\/(branches|tags)(\?|$)/.test(url)) requested.push(url)
  })

  await submitSearch(page, "(", { mode: "regex" })

  const input = page.getByLabel("検索語")
  const error = page
    .getByRole("alert")
    .filter({ hasText: "正規表現が不正です" })
  await expect(error).toBeVisible()
  await expect(input).toHaveAttribute("aria-invalid", "true")
  await expect(searchResultRegion(page)).toContainText(
    "まだ検索結果がありません",
  )
  expect(requested).toEqual([])

  await input.fill("(release)")
  await expect(error).toHaveCount(0)
})

test("「一致ありだけを表示」で、一致なしの行が消える", async ({ page }) => {
  await searchRefs(page, "release")
  const region = searchResultRegion(page)

  await region.getByRole("checkbox", { name: "一致ありだけを表示" }).check()
  await expect(repositoryRow(page, "web-console")).toBeVisible()
  await expect(repositoryRow(page, "billing-api")).toHaveCount(0)

  await region.getByRole("checkbox", { name: "一致ありだけを表示" }).uncheck()
  await expect(repositoryRow(page, "billing-api")).toBeVisible()
})

test("ref の名前が、ref のページへのリンクになる", async ({ page, target }) => {
  await searchRefs(page, "release/2026-07")

  const link = repositoryRow(page, "admin-portal").getByRole("link", {
    name: "release/2026-07",
  })
  await expect(link).toHaveAttribute(
    "href",
    new RegExp(`${TARGETS[target].refLinkPath}release/2026-07$`),
  )
})

test("100件を超えるブランチも、ページをまたいで全件を取得する", async ({
  page,
}) => {
  await searchRefs(page, "bulk/")

  const admin = repositoryRow(page, "admin-portal")
  await expect(admin).toContainText("一致あり")
  await expect(admin).toContainText("bulk/001")
  await expect(admin).toContainText("bulk/101")
  await expect(admin).not.toContainText("上限")
  await expect(searchResultRegion(page).getByRole("definition")).toHaveText([
    "1",
    "11",
  ])
})

test("入力・選択・Namespace を変えると、結果が消える", async ({
  page,
  target,
}) => {
  const region = searchResultRegion(page)
  const empty = region.getByText("まだ検索結果がありません")

  await searchRefs(page, "release")
  await page.getByLabel("検索語").fill("release/")
  await expect(empty).toBeVisible()

  await page.getByRole("button", { name: "検索", exact: true }).click()
  await expect(repositoryRow(page, "web-console")).toBeVisible()
  await page
    .getByRole("radiogroup", { name: "照合方法" })
    .getByRole("radio", { name: /正規表現/ })
    .check()
  await expect(empty).toBeVisible()

  await page.getByRole("button", { name: "検索", exact: true }).click()
  await expect(repositoryRow(page, "web-console")).toBeVisible()
  await page
    .getByRole("radiogroup", { name: "種別" })
    .getByRole("radio", { name: "タグ", exact: true })
    .check()
  await expect(empty).toBeVisible()

  await page.getByRole("button", { name: "検索", exact: true }).click()
  await expect(repositoryRow(page, "billing-api")).toBeVisible()
  const panel = await openSelectionPanel(page)
  await panel.getByRole("checkbox", { name: /^billing-api / }).uncheck()
  await closeSelectionPanel(page)
  await expect(empty).toBeVisible()

  await page.getByRole("button", { name: "検索", exact: true }).click()
  await expect(repositoryRow(page, "web-console")).toBeVisible()
  await chooseNamespace(page, target, "acme-labs")
  await expect(empty).toBeVisible()
})

test.describe("狭い画面", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("結果が、横にはみ出さない", async ({ page }) => {
    await searchRefs(page, "release")
    await expect(repositoryRow(page, "admin-portal")).toContainText(
      "release/2026-07",
    )

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
