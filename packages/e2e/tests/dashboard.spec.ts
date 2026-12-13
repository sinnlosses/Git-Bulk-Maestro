import { expect, test } from "../src/fixtures"
import {
  countExtrasRequests,
  dashboardNamespaceSwitch,
  failTagRequests,
  holdTagRequests,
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

test("見出しの右の切替で Namespace を切り替えると一覧が替わる", async ({
  page,
  target,
}) => {
  await page.goto("/")
  await expect(repositoryRow(page, "billing-api")).toBeVisible()

  const namespaceSwitch = dashboardNamespaceSwitch(page, target)
  await namespaceSwitch
    .getByRole("button", {
      name: `${TARGETS[target].namespaceLabel}を切り替える`,
    })
    .click()
  await page.getByRole("button", { name: /^acme-labs / }).click()

  await expect(namespaceSwitch).toContainText("acme-labs")
  await expect(repositoryRow(page, "billing-api")).toHaveCount(0)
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
  const release = await holdTagRequests(page, ["billing-api"])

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
  await failTagRequests(page, "billing-api")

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

test("別の画面へ移って戻ると、最新タグと直近の CI を取り直さず前の値を出す", async ({
  page,
}) => {
  const extras = countExtrasRequests(page)
  await page.goto("/")
  const billing = repositoryRow(page, "billing-api")
  await expect(billing.getByRole("cell").nth(TAG_CELL)).toHaveText("v1.1.0")
  await expect(billing.getByRole("cell").nth(CI_CELL)).toContainText("成功")
  await expect(page.getByLabel("最新タグを取得中")).toHaveCount(0)
  const before = extras.count()

  await page.getByRole("link", { name: "タグ作成", exact: true }).click()
  await expect(page).toHaveURL(/\/tag/)
  await page.getByRole("link", { name: "ダッシュボード", exact: true }).click()

  await expect(billing.getByRole("cell").nth(TAG_CELL)).toHaveText("v1.1.0")
  await expect(billing.getByRole("cell").nth(CI_CELL)).toContainText("成功")
  await expect(page.getByLabel("最新タグを取得中")).toHaveCount(0)
  expect(extras.count()).toBe(before)
})

test("取得から5分を過ぎて戻ると、前の値を出したまま最新タグを取り直す", async ({
  page,
}) => {
  await page.clock.install()
  const extras = countExtrasRequests(page)
  await page.goto("/")
  const billing = repositoryRow(page, "billing-api")
  await expect(billing.getByRole("cell").nth(TAG_CELL)).toHaveText("v1.1.0")
  await expect(page.getByLabel("最新タグを取得中")).toHaveCount(0)
  await page.getByRole("link", { name: "タグ作成", exact: true }).click()
  await expect(page).toHaveURL(/\/tag/)
  await page.clock.fastForward("05:01")
  const before = extras.count()
  const release = await holdTagRequests(page, ["billing-api"])

  await page.getByRole("link", { name: "ダッシュボード", exact: true }).click()

  await expect.poll(() => extras.count()).toBeGreaterThan(before)
  await expect(billing.getByRole("cell").nth(TAG_CELL)).toHaveText("v1.1.0")
  await expect(page.getByLabel("最新タグを取得中")).toHaveCount(0)
  release()
})

test("最新タグと CI を同時に取得するリポジトリは8件まで", async ({ page }) => {
  const requested = new Set<string>()
  page.on("request", (request) => {
    const url = new URL(request.url())
    if (isTagListRequest(url)) requested.add(url.pathname)
  })
  const release = await holdTagRequests(page)

  await page.goto("/")

  await expect.poll(() => requested.size).toBe(8)
  await page.waitForTimeout(500)
  expect(requested.size).toBe(8)
  release()
  await expect(
    repositoryRow(page, "billing-api").getByRole("cell").nth(TAG_CELL),
  ).toHaveText("v1.1.0")
})
