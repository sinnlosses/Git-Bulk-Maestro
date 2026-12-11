import { fileURLToPath } from "node:url"
import type { PlatformKind } from "@git-bulk-maestro/core"
import { CONTROL_PREFIX } from "@git-bulk-maestro/fake-platform"
import type { Page } from "@playwright/test"
import { expect, test } from "../src/fixtures"
import { FAKE_PLATFORM_ORIGIN } from "../src/origins"
import {
  buildDiffReport,
  closeSelectionPanel,
  confirmationDialog,
  isTagListRequest,
  openSelectionPanel,
  previewBranches,
  previewChangeRequests,
  previewCiRuns,
  previewDefaultBranch,
  previewTags,
  repositoryRow,
  runTagAndBranchCreation,
  searchRefs,
} from "../src/steps"
import { TARGETS } from "../src/targets"

type Screen = {
  name: string
  path: string
  /** 接続するプラットフォーム。省略時は GitHub 互換。 */
  target?: PlatformKind
  /** `page.goto` の前に呼ぶ(要求の保留・差し替えを張る)。返した関数は、撮影のあとに呼ぶ。 */
  before?: (page: Page) => Promise<(() => void) | undefined>
  prepare: (page: Page) => Promise<void>
}

const HELD_REPOSITORIES = ["billing-api", "auth-service", "web-console"]

async function holdTagRequests(page: Page): Promise<() => void> {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    (url) => HELD_REPOSITORIES.some((name) => isTagListRequest(url, name)),
    async (route) => {
      await gate
      await route.continue().catch(() => undefined)
    },
  )
  return release
}

async function failTagRequests(page: Page, repository: string): Promise<void> {
  await page.route(
    (url) => isTagListRequest(url, repository),
    async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 500,
        headers: { "access-control-allow-origin": "*" },
        contentType: "application/json",
        body: JSON.stringify({ message: "Server Error" }),
      })
    },
  )
}

// 撮影は `/history` を開いたあとに準備を呼ぶので、実行は操作の画面で行い、
// 実行のあとに `/history` を開き直す。
async function openHistoryAfterRuns(page: Page): Promise<void> {
  await runTagAndBranchCreation(page)
  await page.goto("/history")
  await expect(
    page.getByRole("list", { name: "実行の一覧" }).getByRole("listitem"),
  ).toHaveCount(2)
}

async function deselect(page: Page, name: string): Promise<void> {
  const panel = await openSelectionPanel(page)
  await panel.getByRole("checkbox", { name: new RegExp(`^${name} `) }).uncheck()
  await closeSelectionPanel(page)
}

// 入力の行を1つ入れた状態で、既定のブランチのプレビューを作る。
async function previewCiScreen(page: Page, target: PlatformKind) {
  const { ciWorkflow, ciTargets } = TARGETS[target]
  await page.getByRole("button", { name: "入力を追加" }).click()
  await page.getByLabel("入力 1 のキー").fill("ENV")
  await page.getByLabel("入力 1 の値").fill("staging")
  await previewCiRuns(page, { workflow: ciWorkflow, targets: ciTargets })
}

async function executeCiScreen(page: Page, target: PlatformKind) {
  await previewCiScreen(page, target)
  await page
    .getByRole("button", {
      name: `${TARGETS[target].ciTargets} 件で CI を実行`,
    })
    .click()
  await expect(
    page.getByRole("region", { name: "実行の進行状況" }),
  ).toContainText("CI 実行が完了")
}

const SCREENS: readonly Screen[] = [
  {
    name: "dashboard",
    path: "/",
    prepare: (page) =>
      expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible(),
  },
  {
    name: "dashboard-extras-loading",
    path: "/",
    before: holdTagRequests,
    prepare: async (page) => {
      await expect(
        page.getByText("12 リポジトリ", { exact: true }),
      ).toBeVisible()
      await expect(repositoryRow(page, "payment-gateway")).toContainText(
        "v3.0.0",
      )
      await expect(
        page.getByLabel("最新タグを取得中").locator("visible=true").first(),
      ).toBeVisible()
    },
  },
  {
    name: "dashboard-extras-failed",
    path: "/",
    before: async (page) => {
      await failTagRequests(page, "billing-api")
      return undefined
    },
    prepare: async (page) => {
      await expect(
        page.getByText("12 リポジトリ", { exact: true }),
      ).toBeVisible()
      await expect(
        repositoryRow(page, "billing-api")
          .getByText("取得失敗")
          .locator("visible=true")
          .first(),
      ).toBeVisible()
      await expect(
        repositoryRow(page, "auth-service")
          .getByText("v2.3.0")
          .locator("visible=true")
          .first(),
      ).toBeVisible()
    },
  },
  {
    name: "dashboard-selection",
    path: "/",
    prepare: async (page) => {
      await deselect(page, "search-indexer")
      await deselect(page, "admin-portal")
      const created = await page.request.post(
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
      await expect(
        page.getByText("13 リポジトリ", { exact: true }),
      ).toBeVisible()
    },
  },
  {
    name: "selection-panel",
    path: "/tag",
    prepare: async (page) => {
      await deselect(page, "search-indexer")
      await openSelectionPanel(page)
    },
  },
  {
    name: "selection-namespaces",
    path: "/tag",
    prepare: async (page) => {
      const panel = await openSelectionPanel(page)
      await panel.getByRole("button", { name: /を切り替える$/ }).click()
      await panel.getByRole("textbox").fill("acme")
    },
  },
  {
    name: "tag-stale",
    path: "/tag",
    prepare: async (page) => {
      await deselect(page, "search-indexer")
      await previewTags(page, 7)
      const panel = await openSelectionPanel(page)
      await panel.getByRole("checkbox", { name: /^search-indexer / }).check()
      await closeSelectionPanel(page)
      await expect(page.getByText("選択が変わりました")).toBeVisible()
    },
  },
  {
    name: "branch-stale",
    path: "/branch",
    prepare: async (page) => {
      await deselect(page, "search-indexer")
      await previewBranches(page, 9)
      const panel = await openSelectionPanel(page)
      await panel.getByRole("checkbox", { name: /^search-indexer / }).check()
      await closeSelectionPanel(page)
      await expect(page.getByText("選択が変わりました")).toBeVisible()
    },
  },
  { name: "tag", path: "/tag", prepare: previewTags },
  { name: "branch", path: "/branch", prepare: previewBranches },
  {
    name: "change-request",
    path: "/change-request",
    prepare: (page) => previewChangeRequests(page),
  },
  {
    name: "change-request-executed",
    path: "/change-request",
    prepare: async (page) => {
      await previewChangeRequests(page)
      await page
        .getByRole("button", { name: "2 件に変更リクエストを作成" })
        .click()
      await expect(
        page.getByRole("region", { name: "実行の進行状況" }),
      ).toContainText("変更リクエスト作成が完了")
    },
  },
  {
    name: "default-branch-preview",
    path: "/default-branch",
    prepare: (page) => previewDefaultBranch(page),
  },
  {
    name: "default-branch-confirm-empty",
    path: "/default-branch",
    prepare: async (page) => {
      await previewDefaultBranch(page)
      await page
        .getByRole("button", { name: "1 件のデフォルトブランチを変更" })
        .click()
      await expect(confirmationDialog(page)).toBeVisible()
    },
  },
  {
    name: "default-branch-confirm-matched",
    path: "/default-branch",
    prepare: async (page) => {
      await previewDefaultBranch(page)
      await page
        .getByRole("button", { name: "1 件のデフォルトブランチを変更" })
        .click()
      const dialog = confirmationDialog(page)
      await dialog.getByRole("textbox").fill("change-default")
      await expect(
        dialog.getByRole("button", { name: "1 件に実行" }),
      ).toBeEnabled()
    },
  },
  {
    name: "default-branch-executed",
    path: "/default-branch",
    prepare: async (page) => {
      await previewDefaultBranch(page)
      await page
        .getByRole("button", { name: "1 件のデフォルトブランチを変更" })
        .click()
      const dialog = confirmationDialog(page)
      await dialog.getByRole("textbox").fill("change-default")
      await dialog.getByRole("button", { name: "1 件に実行" }).click()
      await expect(
        page.getByRole("region", { name: "実行の進行状況" }),
      ).toContainText("デフォルトブランチ変更が完了")
    },
  },
  {
    name: "ci-preview",
    path: "/ci",
    prepare: (page) => previewCiScreen(page, "github"),
  },
  {
    name: "ci-executed",
    path: "/ci",
    prepare: (page) => executeCiScreen(page, "github"),
  },
  {
    name: "ci-preview-gitlab",
    path: "/ci",
    target: "gitlab",
    prepare: (page) => previewCiScreen(page, "gitlab"),
  },
  {
    name: "ci-executed-gitlab",
    path: "/ci",
    target: "gitlab",
    prepare: (page) => executeCiScreen(page, "gitlab"),
  },
  {
    name: "diff",
    path: "/diff",
    prepare: (page) => buildDiffReport(page),
  },
  {
    name: "diff-expanded",
    path: "/diff",
    prepare: async (page) => {
      await buildDiffReport(page)
      await page
        .getByRole("button", {
          name: "acme-platform/billing-api のコミットを開く",
        })
        .click()
      await expect(page.getByText("Change 8")).toBeVisible()
    },
  },
  {
    name: "search",
    path: "/search",
    prepare: (page) => searchRefs(page, "release"),
  },
  {
    // ブランチが上限(1,000件)を1件超えるリポジトリを足し、結果が一部であることを出す。
    name: "search-truncated",
    path: "/search",
    prepare: async (page) => {
      const extra = Object.fromEntries(
        Array.from({ length: 999 }, (_, index) => [`z/${index}`, 1]),
      )
      const created = await page.request.post(
        `${FAKE_PLATFORM_ORIGIN}${CONTROL_PREFIX}/repositories`,
        {
          data: {
            namespace: "acme-platform",
            repository: {
              name: "monorepo",
              defaultBranch: "main",
              history: ["init"],
              branches: { "release/2026-09": 1, ...extra },
            },
          },
        },
      )
      expect(created.status()).toBe(201)
      await page.reload()
      await searchRefs(page, "release")
      await expect(
        page.getByRole("row").filter({ hasText: "monorepo" }),
      ).toContainText("上限")
    },
  },
  {
    name: "connection",
    path: "/connection",
    prepare: (page) =>
      expect(page.getByLabel("ホスト URL")).toHaveValue(TARGETS.github.host),
  },
  {
    name: "history-empty",
    path: "/history",
    prepare: (page) =>
      expect(page.getByText("実行履歴がありません")).toBeVisible(),
  },
  {
    name: "history",
    path: "/history",
    prepare: openHistoryAfterRuns,
  },
  {
    name: "history-expanded",
    path: "/history",
    prepare: async (page) => {
      await openHistoryAfterRuns(page)
      await page
        .getByRole("button", {
          name: /^タグ作成 .* のリポジトリごとの結果を開く$/,
        })
        .click()
      await expect(repositoryRow(page, "payment-gateway")).toContainText(
        "権限がありません",
      )
    },
  },
]

const SCHEMES = ["light", "dark"] as const
const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const

test.use({ connected: true })

for (const colorScheme of SCHEMES) {
  for (const size of SIZES) {
    test.describe(`${colorScheme} ${size.width}x${size.height}`, () => {
      test.use({ colorScheme, viewport: size })

      for (const screen of SCREENS) {
        test.describe(screen.name, () => {
          test.use({ target: screen.target ?? "github" })

          test("撮影", async ({ page }) => {
            const release = await screen.before?.(page)
            await page.goto(screen.path)
            await screen.prepare(page)
            await page.evaluate(() => document.fonts.ready)
            const scrollHeight = await page.evaluate(
              () => document.documentElement.scrollHeight,
            )
            await page.setViewportSize({
              width: size.width,
              height: Math.max(scrollHeight, size.height),
            })
            await page.screenshot({
              path: fileURLToPath(
                new URL(
                  `../screenshots/${screen.name}-${colorScheme}-${size.width}x${size.height}.png`,
                  import.meta.url,
                ),
              ),
              animations: "disabled",
            })
            release?.()
          })
        })
      }
    })
  }
}
