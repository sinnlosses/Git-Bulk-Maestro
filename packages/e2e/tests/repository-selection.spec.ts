import { CONTROL_PREFIX } from "@git-bulk-maestro/fake-platform"
import { expect, test } from "../src/fixtures"
import { FAKE_PLATFORM_ORIGIN } from "../src/origins"
import {
  chooseNamespace,
  closeSelectionPanel,
  isRepositoryListRequest,
  openSelectionPanel,
  selectionPill,
} from "../src/steps"
import { TARGETS } from "../src/targets"

test.use({ connected: true })

const BILLING_API_ROW = "acme-platform/billing-api を選択"

/** GitHub は `/user/orgs`、GitLab は `/namespaces`。 */
function isNamespaceListRequest(url: URL): boolean {
  return (
    url.origin === FAKE_PLATFORM_ORIGIN &&
    /\/(user\/orgs|namespaces)$/.test(url.pathname)
  )
}

test("パネルで外した選択が、ダッシュボードの行と再読み込みの後に反映される", async ({
  page,
}) => {
  await page.goto("/")
  await expect(selectionPill(page)).toHaveAccessibleName(
    /acme-platform 12 \/ 12 リポジトリ$/,
  )

  const panel = await openSelectionPanel(page)
  await panel.getByRole("checkbox", { name: /^billing-api / }).uncheck()
  await closeSelectionPanel(page)

  await expect(selectionPill(page)).toHaveAccessibleName(/11 \/ 12 リポジトリ/)
  await expect(
    page.getByRole("checkbox", { name: BILLING_API_ROW }),
  ).not.toBeChecked()

  await page.reload()
  await expect(selectionPill(page)).toHaveAccessibleName(/11 \/ 12 リポジトリ/)
  await expect(
    page.getByRole("checkbox", { name: BILLING_API_ROW }),
  ).not.toBeChecked()
})

test("ダッシュボードの操作がヘッダーのピルと同じ選択を変える", async ({
  page,
}) => {
  await page.goto("/")

  await page.getByRole("button", { name: "すべて解除" }).click()
  await expect(selectionPill(page)).toHaveAccessibleName(/0 \/ 12 リポジトリ/)

  await page.getByRole("checkbox", { name: BILLING_API_ROW }).check()
  await page.getByRole("radio", { name: /^選択中 1$/ }).click()
  await expect(page.getByRole("checkbox", { name: /を選択$/ })).toHaveCount(1)
  await expect(selectionPill(page)).toHaveAccessibleName(/1 \/ 12 リポジトリ/)

  await page.getByRole("radio", { name: /^すべて 12$/ }).click()
  await page.getByRole("button", { name: "すべて選択" }).click()
  await expect(selectionPill(page)).toHaveAccessibleName(/12 \/ 12 リポジトリ/)
})

test("Namespace を切り替えて戻すと、前回の選択が復元される", async ({
  page,
  target,
}) => {
  await page.goto("/")
  const panel = await openSelectionPanel(page)
  await panel.getByRole("checkbox", { name: /^billing-api / }).uncheck()
  await closeSelectionPanel(page)

  await chooseNamespace(page, target, "acme-labs")
  await expect(selectionPill(page)).toHaveAccessibleName(/acme-labs/)

  await chooseNamespace(page, target, "acme-platform")
  await expect(selectionPill(page)).toHaveAccessibleName(
    /acme-platform 11 \/ 12 リポジトリ/,
  )
})

test("増えたリポジトリは「新規」と表示されて選択されず、パネルを閉じると既知になる", async ({
  page,
  request,
}) => {
  await page.goto("/")
  await expect(selectionPill(page)).toHaveAccessibleName(/12 \/ 12 リポジトリ/)

  const created = await request.post(
    `${FAKE_PLATFORM_ORIGIN}${CONTROL_PREFIX}/repositories`,
    {
      data: {
        namespace: "acme-platform",
        repository: {
          name: "release-tools",
          defaultBranch: "main",
          history: ["init"],
        },
      },
    },
  )
  expect(created.status()).toBe(201)

  await page.reload()
  await expect(selectionPill(page)).toHaveAccessibleName(
    /12 \/ 13 リポジトリ、新規 1 件/,
  )
  await expect(
    page.getByRole("checkbox", { name: "acme-platform/release-tools を選択" }),
  ).not.toBeChecked()

  const panel = await openSelectionPanel(page)
  await expect(panel.getByText("新規", { exact: true })).toBeVisible()
  await closeSelectionPanel(page)

  await expect(selectionPill(page)).not.toHaveAccessibleName(/新規/)
  await page.reload()
  await expect(selectionPill(page)).toHaveAccessibleName(/12 \/ 13 リポジトリ$/)
})

test("一覧の取得は画面をまたいで共有され、画面の移動で取り直さない", async ({
  page,
}) => {
  const listRequests: string[] = []
  page.on("request", (request) => {
    if (
      /\/orgs\/acme-platform\/repos|\/groups\/acme-platform/.test(request.url())
    ) {
      listRequests.push(request.url())
    }
  })

  await page.goto("/")
  await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
  const afterLoad = listRequests.length
  expect(afterLoad).toBeGreaterThan(0)

  await page.getByRole("link", { name: "タグ作成", exact: true }).click()
  await page.getByRole("link", { name: "ダッシュボード", exact: true }).click()
  await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
  expect(listRequests.length).toBe(afterLoad)
})

test("保存した Namespace が一覧に無いと、選択を外し保存値も消す", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "gbm:namespace",
      JSON.stringify({ path: "acme-retired" }),
    )
  })

  await page.goto("/")

  await expect(selectionPill(page)).toHaveAccessibleName("対象の選択: 未選択")
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("gbm:namespace")))
    .toBeNull()
})

test("リポジトリの一覧の取得に失敗すると再試行でき、再試行のあいだは取得中を出す", async ({
  page,
}) => {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let attempts = 0
  await page.route(isRepositoryListRequest, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.continue()
      return
    }
    attempts += 1
    if (attempts === 1) {
      await route.fulfill({
        status: 500,
        headers: { "access-control-allow-origin": "*" },
        contentType: "application/json",
        body: JSON.stringify({ message: "boom", error: "boom" }),
      })
      return
    }
    await gate
    await route.continue()
  })

  await page.goto("/")
  await expect(
    page.getByText("リポジトリ一覧の取得に失敗しました"),
  ).toBeVisible()

  await page.getByRole("button", { name: "再試行" }).click()
  await expect(page.getByText("取得中…", { exact: true })).toBeVisible()

  release()
  await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
})

test("Namespace の一覧の取得に失敗すると再試行でき、再試行のあいだは取得中を出す", async ({
  page,
  target,
}) => {
  const label = TARGETS[target].namespaceLabel
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let attempts = 0
  await page.route(isNamespaceListRequest, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.continue()
      return
    }
    attempts += 1
    if (attempts === 1) {
      await route.fulfill({
        status: 500,
        headers: { "access-control-allow-origin": "*" },
        contentType: "application/json",
        body: JSON.stringify({ message: "boom", error: "boom" }),
      })
      return
    }
    await gate
    await route.continue()
  })

  await page.goto("/")
  await expect(page.getByText(`${label}の取得に失敗しました`)).toBeVisible()

  await page.getByRole("button", { name: "再試行" }).click()
  await expect(page.getByText(`${label}を取得中…`)).toBeVisible()

  release()
  await expect(selectionPill(page)).toHaveAccessibleName(/acme-platform/)
})
