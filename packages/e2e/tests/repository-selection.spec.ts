import { expect, test } from "../src/fixtures"
import { FAKE_PLATFORM_ORIGIN } from "../src/origins"
import {
  chooseNamespace,
  closeSelectionPanel,
  dashboardNamespaceSwitch,
  deselectRepository,
  isRepositoryListRequest,
  openSelectionPanel,
  previewTags,
  selectionPanel,
  targetPanel,
  targetSummary,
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

test("ダッシュボードで外した選択が、行と再読み込みの後に反映される", async ({
  page,
  target,
}) => {
  await page.goto("/")
  await expect(dashboardNamespaceSwitch(page, target)).toContainText(
    "acme-platform",
  )
  await expect(page.getByRole("radio", { name: /^選択中 12$/ })).toBeVisible()

  await deselectRepository(page, "billing-api")

  await expect(page.getByRole("radio", { name: /^選択中 11$/ })).toBeVisible()
  await expect(
    page.getByRole("checkbox", { name: BILLING_API_ROW }),
  ).not.toBeChecked()

  await page.reload()
  await expect(page.getByRole("radio", { name: /^選択中 11$/ })).toBeVisible()
  await expect(
    page.getByRole("checkbox", { name: BILLING_API_ROW }),
  ).not.toBeChecked()
})

test("ダッシュボードの操作が、選択中の件数と絞り込みに反映される", async ({
  page,
}) => {
  await page.goto("/")

  await page.getByRole("button", { name: "すべて解除" }).click()
  await expect(page.getByRole("radio", { name: /^選択中 0$/ })).toBeVisible()

  await page.getByRole("checkbox", { name: BILLING_API_ROW }).check()
  await page.getByRole("radio", { name: /^選択中 1$/ }).click()
  await expect(page.getByRole("checkbox", { name: /を選択$/ })).toHaveCount(1)

  await page.getByRole("radio", { name: /^すべて 12$/ }).click()
  await page.getByRole("button", { name: "すべて選択" }).click()
  await expect(page.getByRole("radio", { name: /^選択中 12$/ })).toBeVisible()
})

test("Namespace を切り替えて戻すと、前回の選択が復元される", async ({
  page,
  target,
}) => {
  await page.goto("/")
  await deselectRepository(page, "billing-api")

  await chooseNamespace(page, target, "acme-labs")
  await expect(dashboardNamespaceSwitch(page, target)).toContainText(
    "acme-labs",
  )

  await chooseNamespace(page, target, "acme-platform")
  await expect(dashboardNamespaceSwitch(page, target)).toContainText(
    "acme-platform",
  )
  await expect(page.getByRole("radio", { name: /^選択中 11$/ })).toBeVisible()
})

test.describe("狭い画面", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("「選択を変更」のシートで選択と Namespace を変えられ、要約に反映される", async ({
    page,
    target,
  }) => {
    await page.goto("/tag")
    await expect(targetSummary(page)).toContainText("12 / 12 件")

    await deselectRepository(page, "billing-api")
    await expect(targetSummary(page)).toContainText("11 / 12 件")

    await chooseNamespace(page, target, "acme-labs")
    await expect(targetSummary(page)).toContainText("acme-labs")
  })

  test("プレビューの「対象の選択を変更」で、シートが開く", async ({ page }) => {
    await page.goto("/tag")
    await deselectRepository(page, "billing-api")
    await previewTags(page, 7)

    await page
      .getByRole("region", { name: "プレビュー" })
      .getByRole("button", { name: "対象の選択を変更" })
      .click()

    await expect(selectionPanel(page)).toBeVisible()
  })

  test("増えたリポジトリは「新規」と表示されて選択されず、シートを閉じると既知になる", async ({
    page,
    controlClient,
  }) => {
    await page.goto("/tag")
    await expect(targetSummary(page)).toContainText("12 / 12 件")

    const created = await controlClient.addRepository("acme-platform", {
      name: "release-tools",
      defaultBranch: "main",
      history: ["init"],
    })
    expect(created.status).toBe(201)

    await page.reload()
    await expect(targetSummary(page)).toContainText("12 / 13 件")
    const panel = await openSelectionPanel(page)
    await expect(panel.getByText("新規", { exact: true })).toBeVisible()
    await expect(
      panel.getByRole("checkbox", { name: /^release-tools( |$)/ }),
    ).not.toBeChecked()
    await closeSelectionPanel(page)

    await page.reload()
    await expect(targetSummary(page)).toContainText("12 / 13 件")
    const reopened = await openSelectionPanel(page)
    await expect(reopened.getByText("新規", { exact: true })).toHaveCount(0)
    await closeSelectionPanel(page)
  })
})

for (const [link, url] of [
  ["タグ作成", /\/tag$/],
  ["実行履歴", /\/history$/],
] as const) {
  test(`一覧の取得は画面をまたいで共有され、「${link}」を経てダッシュボードへ戻っても取り直さない`, async ({
    page,
  }) => {
    const listRequests: string[] = []
    page.on("request", (request) => {
      if (
        /\/orgs\/acme-platform\/repos|\/groups\/acme-platform/.test(
          request.url(),
        )
      ) {
        listRequests.push(request.url())
      }
    })

    await page.goto("/")
    await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
    const afterLoad = listRequests.length
    expect(afterLoad).toBeGreaterThan(0)

    await page.getByRole("link", { name: link, exact: true }).click()
    await expect(page).toHaveURL(url)
    await page
      .getByRole("link", { name: "ダッシュボード", exact: true })
      .click()
    await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
    expect(listRequests.length).toBe(afterLoad)
  })
}

test("保存した Namespace が一覧に無いと、選択を外し保存値も消す", async ({
  page,
  target,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "gcon:namespace",
      JSON.stringify({ path: "acme-retired" }),
    )
  })

  await page.goto("/")

  await expect(dashboardNamespaceSwitch(page, target)).toContainText(
    "選択してください",
  )
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("gcon:namespace")))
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
  const namespaceSwitch = dashboardNamespaceSwitch(page, target)
  await expect(
    namespaceSwitch.getByText(`${label}の取得に失敗しました`),
  ).toBeVisible()

  await namespaceSwitch.getByRole("button", { name: "再試行" }).click()
  await expect(namespaceSwitch.getByText(`${label}を取得中…`)).toBeVisible()

  release()
  await expect(namespaceSwitch).toContainText("acme-platform")
})

test("広い幅の /tag で Namespace の一覧の取得に失敗すると、固定パネルに再試行が出て、再試行で一覧が出る", async ({
  page,
  target,
}) => {
  const label = TARGETS[target].namespaceLabel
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
    await route.continue()
  })

  await page.goto("/tag")
  const panel = targetPanel(page)
  await expect(panel.getByText(`${label}の取得に失敗しました`)).toBeVisible()

  await panel.getByRole("button", { name: "再試行" }).click()
  await expect(panel).toContainText("12 / 12 件")
})

test("切替の横の印は、ホバーとキーボードのフォーカスで説明を出す", async ({
  page,
  target,
}) => {
  await page.goto("/tag")
  const panel = targetPanel(page)
  const hint = panel.getByRole("button", {
    name: `${TARGETS[target].namespaceLabel}の切替と選択の記憶について`,
  })
  const description = page.getByText("表示中のプレビューは破棄されます")

  await expect(description).toHaveCount(0)
  await hint.hover()
  await expect(description).toBeVisible()

  await page.mouse.move(0, 0)
  await expect(description).toHaveCount(0)

  await hint.focus()
  await page.keyboard.press("Tab")
  await page.keyboard.press("Shift+Tab")
  await expect(description).toBeVisible()
})

test("ダッシュボードで「新規」を見たあと、「実行履歴」へ移って「ダッシュボード」へ戻ると「新規」が消える", async ({
  page,
  controlClient,
}) => {
  await page.goto("/")
  await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
  const created = await controlClient.addRepository("acme-platform", {
    name: "release-tools",
    defaultBranch: "main",
    history: ["init"],
  })
  expect(created.status).toBe(201)

  await page.reload()
  await expect(page.getByText("13 リポジトリ", { exact: true })).toBeVisible()
  await expect(page.getByText("新規", { exact: true })).toBeVisible()

  await page.getByRole("link", { name: "実行履歴", exact: true }).click()
  await expect(page).toHaveURL(/\/history$/)
  await page.getByRole("link", { name: "ダッシュボード", exact: true }).click()

  await expect(page.getByText("13 リポジトリ", { exact: true })).toBeVisible()
  await expect(page.getByText("新規", { exact: true })).toHaveCount(0)
})

test("固定パネルでチェックを外すと、件数とプレビューの選択外が変わり、ヘッダーに対象のピルは出ない", async ({
  page,
}) => {
  await page.goto("/tag")
  const panel = targetPanel(page)
  await expect(panel).toContainText("12 / 12 件")

  await panel.getByRole("checkbox", { name: /^billing-api( |$)/ }).uncheck()

  await expect(panel).toContainText("11 / 12 件")
  await expect(
    page.getByRole("banner").getByRole("button", { name: /^対象の選択:/ }),
  ).toHaveCount(0)

  await previewTags(page, 7)
  await expect(page.getByRole("region", { name: "プレビュー" })).toContainText(
    "選択外 1 件",
  )
})

test("固定パネルから Namespace を切り替えられる", async ({ page, target }) => {
  await page.goto("/tag")
  const panel = targetPanel(page)

  await panel
    .getByRole("button", {
      name: `${TARGETS[target].namespaceLabel}を切り替える`,
    })
    .click()
  await panel.getByRole("button", { name: /^acme-labs / }).click()

  await expect(panel).toContainText("acme-labs")
  await expect(
    panel.getByRole("checkbox", { name: /^billing-api( |$)/ }),
  ).toHaveCount(0)
})

test("固定パネルに出た「新規」の印は、画面を移ると既知になって消える", async ({
  page,
  controlClient,
}) => {
  await page.goto("/tag")
  await expect(targetPanel(page)).toContainText("12 / 12 件")
  const created = await controlClient.addRepository("acme-platform", {
    name: "release-tools",
    defaultBranch: "main",
    history: ["init"],
  })
  expect(created.status).toBe(201)

  await page.reload()
  const panel = targetPanel(page)
  await expect(panel.getByText("新規", { exact: true })).toBeVisible()

  await page.getByRole("link", { name: "ブランチ作成", exact: true }).click()
  await expect(page).toHaveURL(/\/branch$/)

  await expect(
    targetPanel(page).getByText("新規", { exact: true }),
  ).toHaveCount(0)
})

const LONG_REPOSITORY_NAME =
  "platform-notification-delivery-retry-scheduler-worker-service"

for (const [title, viewport] of [
  ["固定パネル", { width: 1440, height: 900 }],
  ["シート", { width: 390, height: 844 }],
] as const) {
  test.describe(title, () => {
    test.use({ viewport })

    test("パネルの幅より長いリポジトリ名が省略されずに全文出て、枠からはみ出さず、既定ブランチは出ない", async ({
      page,
      controlClient,
    }) => {
      const created = await controlClient.addRepository("acme-platform", {
        name: LONG_REPOSITORY_NAME,
        defaultBranch: "main",
        history: ["init"],
      })
      expect(created.status).toBe(201)

      await page.goto("/tag")
      const panel = await openSelectionPanel(page)
      const name = panel.getByText(LONG_REPOSITORY_NAME, { exact: true })
      await expect(name).toBeVisible()

      const [nameBox, panelBox] = await Promise.all([
        name.boundingBox(),
        panel.boundingBox(),
      ])
      expect(nameBox).not.toBeNull()
      expect(panelBox).not.toBeNull()
      if (nameBox === null || panelBox === null) return
      expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(
        panelBox.x + panelBox.width,
      )
      expect(nameBox.height).toBeGreaterThan(20)
      await expect(panel.getByText("main", { exact: true })).toHaveCount(0)
    })
  })
}
