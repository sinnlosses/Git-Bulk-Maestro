import { fileURLToPath } from "node:url"
import type { PlatformKind } from "@git-conductor/core"
import type { ControlClient } from "@git-conductor/fake-platform"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../src/fixtures"
import {
  buildDiffReport,
  closeSelectionPanel,
  confirmationDialog,
  deselectRepository,
  executeAndWait,
  failTagRequests,
  holdTagRequests,
  openSelectionPanel,
  previewBranches,
  previewChangeRequests,
  previewCiRuns,
  previewDefaultBranch,
  previewTags,
  progressRegion,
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
  prepare: (page: Page, control: ControlClient) => Promise<void>
}

const HELD_REPOSITORIES = ["billing-api", "auth-service", "web-console"]

// 撮影は `/history` を開いたあとに準備を呼ぶので、実行は操作の画面で行い、
// 実行のあとに `/history` を開き直す。
async function openHistoryAfterRuns(page: Page): Promise<void> {
  await runTagAndBranchCreation(page)
  await page.goto("/history")
  await expect(
    page.getByRole("list", { name: "実行の一覧" }).getByRole("listitem"),
  ).toHaveCount(2)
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
  await executeAndWait(
    page,
    `${TARGETS[target].ciTargets} 件で CI を実行`,
    "CI 実行が完了",
  )
}

// プレビューを作ったあとに選択を変え、「選択が変わりました」を出す。
function staleScreen(
  name: string,
  path: string,
  preview: (page: Page) => Promise<void>,
): Screen {
  return {
    name,
    path,
    prepare: async (page) => {
      await deselectRepository(page, "search-indexer")
      await preview(page)
      const panel = await openSelectionPanel(page)
      await panel
        .getByRole("checkbox", { name: /^search-indexer( |$)/ })
        .check()
      await closeSelectionPanel(page)
      await expect(page.getByText("選択が変わりました")).toBeVisible()
    },
  }
}

// デフォルトブランチのプレビューから確認のダイアログを開き、`finish` で続きを行う。
function defaultBranchConfirmScreen(
  name: string,
  finish: (page: Page, dialog: Locator) => Promise<void>,
): Screen {
  return {
    name,
    path: "/default-branch",
    prepare: async (page) => {
      await previewDefaultBranch(page)
      await page
        .getByRole("button", { name: "1 件のデフォルトブランチを変更" })
        .click()
      await finish(page, confirmationDialog(page))
    },
  }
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
    before: (page) => holdTagRequests(page, HELD_REPOSITORIES),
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
    prepare: async (page, control) => {
      await deselectRepository(page, "search-indexer")
      await deselectRepository(page, "admin-portal")
      const created = await control.addRepository("acme-platform", {
        name: "release-tools",
        defaultBranch: "main",
        history: ["init"],
      })
      expect(created.status).toBe(201)
      await page.reload()
      await expect(
        page.getByText("13 リポジトリ", { exact: true }),
      ).toBeVisible()
    },
  },
  {
    name: "selection-panel",
    path: "/tag",
    prepare: async (page, control) => {
      const created = await control.addRepository("acme-platform", {
        name: "platform-notification-delivery-retry-scheduler-worker-service",
        defaultBranch: "main",
        history: ["init"],
      })
      expect(created.status).toBe(201)
      await page.reload()
      await expect(page.locator("body")).toContainText("13 / 13 件")
      await deselectRepository(page, "search-indexer")
      await openSelectionPanel(page)
    },
  },
  {
    name: "info-hint",
    path: "/tag",
    prepare: async (page) => {
      const panel = await openSelectionPanel(page)
      await panel
        .getByRole("button", { name: /の切替と選択の記憶について$/ })
        .hover()
      await expect(
        page.getByText("表示中のプレビューは破棄されます"),
      ).toBeVisible()
    },
  },
  {
    name: "info-hint-tag-ref",
    path: "/tag",
    prepare: async (page) => {
      await page
        .getByRole("button", { name: "作成されない条件について" })
        .hover()
      await expect(
        page.getByText("ブランチがないリポジトリには作成されません。"),
      ).toBeVisible()
    },
  },
  {
    name: "info-hint-default-branch",
    path: "/default-branch",
    prepare: async (page) => {
      await page.getByRole("button", { name: "事前チェックについて" }).hover()
      await expect(
        page.getByText("書き込み権限は実行時に判明します。"),
      ).toBeVisible()
    },
  },
  {
    name: "info-hint-dashboard",
    path: "/",
    prepare: async (page) => {
      await page.getByRole("button", { name: "取得結果の保持について" }).hover()
      await expect(
        page.getByText("ページングは持たず全件を出します。"),
      ).toBeVisible()
    },
  },
  {
    name: "info-hint-search",
    path: "/search",
    prepare: async (page) => {
      await page
        .getByRole("button", { name: "一致と取得の範囲について" })
        .hover()
      await expect(
        page.getByText("名前の一部に一致すれば当たりです。"),
      ).toBeVisible()
    },
  },
  {
    name: "info-hint-diff",
    path: "/diff",
    prepare: async (page) => {
      await page.getByRole("button", { name: "比較の向きについて" }).hover()
      await expect(
        page.getByText("比較先が比較元より先に持つコミット"),
      ).toBeVisible()
    },
  },
  {
    name: "info-hint-history",
    path: "/history",
    prepare: async (page) => {
      await page.getByRole("button", { name: "実行履歴の保持について" }).hover()
      await expect(page.getByText("直近30日の実行を保持し")).toBeVisible()
    },
  },
  {
    name: "info-hint-connection",
    path: "/connection",
    prepare: async (page) => {
      await page.getByRole("button", { name: "トークンの扱いについて" }).hover()
      await expect(
        page.getByText("個人アクセストークンを使います。"),
      ).toBeVisible()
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
  staleScreen("tag-stale", "/tag", (page) => previewTags(page, 7)),
  staleScreen("branch-stale", "/branch", (page) => previewBranches(page, 9)),
  {
    name: "tag-current",
    path: "/tag",
    prepare: async (page) => {
      await expect(repositoryRow(page, "billing-api")).toContainText("v1.1.0")
    },
  },
  {
    name: "branch-current",
    path: "/branch",
    prepare: async (page) => {
      await expect(
        page.getByRole("row", { name: /^main 11 \/ 12$/ }),
      ).toBeVisible()
    },
  },
  {
    name: "branch-current-expanded",
    path: "/branch",
    prepare: async (page) => {
      await page.getByRole("button", { name: "main", exact: true }).click()
      await expect(
        page.getByRole("region", { name: "プレビュー" }),
      ).toContainText("legacy-importer")
    },
  },
  {
    name: "branch-source-suggestions",
    path: "/branch",
    prepare: async (page) => {
      const source = page.getByRole("combobox", { name: "元ブランチ" })
      await source.fill("")
      await source.blur()
      await source.focus()
      await expect(page.getByRole("option", { name: /^main/ })).toBeVisible()
    },
  },
  {
    name: "change-request-current",
    path: "/change-request",
    prepare: async (page) => {
      await expect(repositoryRow(page, "mobile-bff")).toContainText("develop")
    },
  },
  {
    name: "ci-current",
    path: "/ci",
    prepare: async (page) => {
      await expect(repositoryRow(page, "billing-api")).toContainText("成功")
    },
  },
  { name: "tag", path: "/tag", prepare: (page) => previewTags(page) },
  { name: "branch", path: "/branch", prepare: (page) => previewBranches(page) },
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
      await executeAndWait(
        page,
        "2 件に変更リクエストを作成",
        "変更リクエスト作成が完了",
      )
    },
  },
  {
    name: "default-branch-current",
    path: "/default-branch",
    prepare: async (page) => {
      await expect(repositoryRow(page, "mobile-bff")).toContainText("develop")
    },
  },
  {
    name: "default-branch-preview",
    path: "/default-branch",
    prepare: (page) => previewDefaultBranch(page),
  },
  defaultBranchConfirmScreen("default-branch-confirm-empty", (_page, dialog) =>
    expect(dialog).toBeVisible(),
  ),
  defaultBranchConfirmScreen(
    "default-branch-confirm-matched",
    async (_page, dialog) => {
      await dialog.getByRole("textbox").fill("change-default")
      await expect(
        dialog.getByRole("button", { name: "1 件に実行" }),
      ).toBeEnabled()
    },
  ),
  defaultBranchConfirmScreen(
    "default-branch-executed",
    async (page, dialog) => {
      await dialog.getByRole("textbox").fill("change-default")
      await dialog.getByRole("button", { name: "1 件に実行" }).click()
      await expect(progressRegion(page)).toContainText(
        "デフォルトブランチ変更が完了",
      )
    },
  ),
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
    name: "diff-latest-tag-contains",
    path: "/diff",
    prepare: async (page) => {
      await buildDiffReport(page, { base: { latestTagContaining: "v1" } })
      await expect(repositoryRow(page, "billing-api")).toContainText(
        "v1.1.0 → main",
      )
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
    prepare: async (page, control) => {
      const extra = Object.fromEntries(
        Array.from({ length: 999 }, (_, index) => [`z/${index}`, 1]),
      )
      const created = await control.addRepository("acme-platform", {
        name: "monorepo",
        defaultBranch: "main",
        history: ["init"],
        branches: { "release/2026-09": 1, ...extra },
      })
      expect(created.status).toBe(201)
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

          test("撮影", async ({ page, controlClient }) => {
            const release = await screen.before?.(page)
            await page.goto(screen.path)
            await screen.prepare(page, controlClient)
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
