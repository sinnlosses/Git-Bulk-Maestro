import { expect, test } from "../src/fixtures"
import {
  isRepositoryListRequest,
  isTagListRequest,
  repositoryRow,
} from "../src/steps"
import { TARGETS } from "../src/targets"

test.use({ connected: true })

// 列の並び: 選択・リポジトリ・デフォルトブランチ・最新タグ・未対応の変更リクエスト・直近の CI。
const TAG_CELL = 3
const CI_CELL = 5

test("選択中の Namespace のリポジトリと、未対応の変更リクエストの件数を表示する", async ({
  page,
  target,
}) => {
  await page.goto("/")

  await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("columnheader", {
      name: TARGETS[target].changeRequestColumn,
    }),
  ).toBeVisible()
  for (const [name, branch, count] of [
    ["billing-api", "main", "3"],
    ["payment-gateway", "main", "5"],
    ["mobile-bff", "develop", "4"],
    ["legacy-importer", "master", "0"],
  ]) {
    const row = repositoryRow(page, name ?? "")
    await expect(row).toBeVisible()
    await expect(row).toContainText(branch ?? "")
    await expect(row.getByRole("cell").nth(4)).toHaveText(count ?? "")
  }
})

test("最新タグと直近の CI が、リンクつきで列に出る", async ({
  page,
  target,
}) => {
  await page.goto("/")
  await expect(
    page.getByRole("columnheader", { name: "最新タグ" }),
  ).toBeVisible()
  await expect(
    page.getByRole("columnheader", {
      name: `直近の${TARGETS[target].ciRunTerm}`,
    }),
  ).toBeVisible()

  const billing = repositoryRow(page, "billing-api")
  await expect(billing.getByRole("cell").nth(TAG_CELL)).toHaveText("v1.1.0")
  await expect(billing.getByRole("cell").nth(CI_CELL)).toContainText("成功")
  await expect(
    repositoryRow(page, "auth-service").getByRole("cell").nth(CI_CELL),
  ).toContainText("失敗")
  await expect(
    repositoryRow(page, "notification-worker").getByRole("cell").nth(CI_CELL),
  ).toContainText("実行中")
  await expect(
    repositoryRow(page, "inventory-api").getByRole("cell").nth(TAG_CELL),
  ).toHaveText("なし")
  await expect(
    repositoryRow(page, "report-batch").getByRole("cell").nth(TAG_CELL),
  ).toHaveText("なし")
  await expect(
    repositoryRow(page, "legacy-importer").getByRole("cell").nth(CI_CELL),
  ).toContainText("実行なし")

  const repositoryLink = billing
    .getByRole("cell")
    .nth(1)
    .getByRole("link", { name: /billing-api/ })
  await expect(repositoryLink).toHaveAttribute("target", "_blank")
  await expect(repositoryLink).toHaveAttribute("rel", /noreferrer/)
  await expect(repositoryLink).toHaveAttribute(
    "href",
    /\/acme-platform\/billing-api$/,
  )

  const tagLink = billing.getByRole("cell").nth(TAG_CELL).getByRole("link")
  await expect(tagLink).toHaveAttribute(
    "href",
    new RegExp(`${TARGETS[target].refLinkPath}v1\\.1\\.0$`),
  )
  await expect(tagLink).toHaveAttribute("target", "_blank")
  await expect(tagLink).toHaveAttribute("rel", /noreferrer/)

  const ciLink = billing.getByRole("cell").nth(CI_CELL).getByRole("link")
  await expect(ciLink).toHaveAttribute(
    "href",
    new RegExp(TARGETS[target].ciRunLinkPath),
  )
  await expect(ciLink).toHaveAttribute("target", "_blank")
  await expect(ciLink).toHaveAttribute("rel", /noreferrer/)
})

test("最新タグの取得中は、その行の最新タグの列だけが取得中になる", async ({
  page,
}) => {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    (url) => isTagListRequest(url, "billing-api"),
    async (route) => {
      await gate
      await route.continue()
    },
  )

  await page.goto("/")

  const billing = repositoryRow(page, "billing-api")
  await expect(billing).toBeVisible()
  await expect(
    billing.getByRole("cell").nth(TAG_CELL).getByLabel("最新タグを取得中"),
  ).toBeVisible()
  await expect(billing).toContainText("main")
  await expect(billing.getByRole("cell").nth(4)).toHaveText("3")
  await expect(
    repositoryRow(page, "auth-service").getByRole("cell").nth(TAG_CELL),
  ).toHaveText("v2.3.0")

  release()
  await expect(billing.getByRole("cell").nth(TAG_CELL)).toHaveText("v1.1.0")
  await expect(billing.getByRole("cell").nth(CI_CELL)).toContainText("成功")
})

test("再同期すると、一覧と最新タグ・直近の CI を取り直す", async ({ page }) => {
  let listRequests = 0
  let tagRequests = 0
  page.on("request", (request) => {
    const url = new URL(request.url())
    if (isRepositoryListRequest(url)) {
      listRequests += 1
    }
    if (request.method() === "GET" && isTagListRequest(url, "billing-api")) {
      tagRequests += 1
    }
  })

  await page.goto("/")
  const billing = repositoryRow(page, "billing-api")
  await expect(billing.getByRole("cell").nth(TAG_CELL)).toHaveText("v1.1.0")
  const listBefore = listRequests
  const tagBefore = tagRequests

  await page.getByRole("button", { name: "再同期" }).click()

  await expect.poll(() => listRequests).toBeGreaterThan(listBefore)
  await expect.poll(() => tagRequests).toBeGreaterThan(tagBefore)
  await expect(billing.getByRole("cell").nth(TAG_CELL)).toHaveText("v1.1.0")
})

test("最新タグの取得に失敗した行は、その列だけが理由を出す", async ({
  page,
}) => {
  await page.route(
    (url) => isTagListRequest(url, "billing-api"),
    async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 500,
        headers: { "access-control-allow-origin": "*" },
        contentType: "application/json",
        body: JSON.stringify({ message: "boom", error: "boom" }),
      })
    },
  )

  await page.goto("/")

  const billing = repositoryRow(page, "billing-api")
  await expect(billing.getByRole("cell").nth(TAG_CELL)).toContainText(
    "取得失敗",
  )
  await expect(billing.getByRole("cell").nth(CI_CELL)).toContainText("成功")
  await expect(billing.getByRole("cell").nth(4)).toHaveText("3")
  await expect(
    repositoryRow(page, "auth-service").getByRole("cell").nth(TAG_CELL),
  ).toHaveText("v2.3.0")
})
