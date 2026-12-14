import { readFile } from "node:fs/promises"
import type { Download, Page } from "@playwright/test"
import { expect, test } from "../src/fixtures"
import { repositoryRow, runTagAndBranchCreation } from "../src/steps"

test.use({ connected: true })

// キーの定義元は packages/web/features/execution/useWriteRunHistory.ts。
// Web のソースは import できないので、値をここに写している。
const HISTORY_STORAGE_KEY = "gcon:write-run-history"

const PERMISSION_REASON =
  "タグを作成する権限がありません(トークンの権限を確認してください)"

function historyList(page: Page) {
  return page.getByRole("list", { name: "実行の一覧" })
}

function tagRow(page: Page) {
  return historyList(page).getByRole("listitem").filter({ hasText: "タグ作成" })
}

async function openHistoryFromSidebar(page: Page): Promise<void> {
  await page.getByRole("link", { name: "実行履歴", exact: true }).click()
  await expect(page).toHaveURL(/\/history$/)
}

async function readDownload(download: Download): Promise<unknown> {
  return JSON.parse(await readFile(await download.path(), "utf8"))
}

test("履歴が0件のとき、空であることと記録される操作を示す", async ({
  page,
}) => {
  await page.goto("/history")

  await expect(
    page.getByRole("heading", { level: 1, name: "実行履歴" }),
  ).toBeVisible()
  const empty = page.locator('[data-slot="empty"]')
  await expect(empty).toContainText("実行履歴がありません")
  await expect(empty).toContainText(
    "タグ作成、ブランチ作成、変更リクエスト作成、デフォルトブランチ変更、CI 実行",
  )
  await expect(empty).not.toContainText("直近30日")
  await page.getByRole("button", { name: "実行履歴の保持について" }).hover()
  await expect(page.getByText("直近30日")).toHaveCount(1)
  await expect(
    page.getByRole("button", { name: "全件を JSON で書き出す" }),
  ).toBeDisabled()
})

test("実行を新しい順に一覧し、件数と Namespace を出す", async ({ page }) => {
  await runTagAndBranchCreation(page)
  await openHistoryFromSidebar(page)

  await expect(historyList(page).getByRole("heading", { level: 2 })).toHaveText(
    ["ブランチ作成", "タグ作成"],
  )
  await expect(tagRow(page)).toContainText("成功 6 件")
  await expect(tagRow(page)).toContainText("失敗 2 件")
  const branchRow = historyList(page)
    .getByRole("listitem")
    .filter({ hasText: "ブランチ作成" })
  await expect(branchRow).toContainText("対象 10 件")
  await expect(branchRow).toContainText("acme-platform")
})

test("行を開くと、リポジトリごとの成否・理由・作成物のリンクを出す", async ({
  page,
}) => {
  await runTagAndBranchCreation(page)
  await openHistoryFromSidebar(page)

  await tagRow(page)
    .getByRole("button", { name: /のリポジトリごとの結果を開く$/ })
    .click()

  const created = repositoryRow(page, "billing-api").getByRole("link", {
    name: "v1.1.1",
  })
  await expect(created).toHaveAttribute("target", "_blank")
  await expect(created).toHaveAttribute("href", /v1\.1\.1$/)
  await expect(repositoryRow(page, "payment-gateway")).toContainText(
    PERMISSION_REASON,
  )
  await expect(repositoryRow(page, "legacy-importer")).toContainText(
    "対象ブランチがありません: main",
  )
})

test("全件と1件を JSON で書き出し、内容が画面と一致する", async ({ page }) => {
  await runTagAndBranchCreation(page)
  await openHistoryFromSidebar(page)

  const [allDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "全件を JSON で書き出す" }).click(),
  ])
  const all = (await readDownload(allDownload)) as {
    id: string
    operationLabel: string
    succeededCount: number
    failedCount: number
    results: { reason?: string }[]
  }[]
  expect(all.map((entry) => entry.operationLabel)).toEqual([
    "ブランチ作成",
    "タグ作成",
  ])
  const tagEntry = all[1]
  expect(tagEntry?.succeededCount).toBe(6)
  expect(tagEntry?.failedCount).toBe(2)
  expect(tagEntry?.results.map((result) => result.reason)).toContain(
    PERMISSION_REASON,
  )

  const [oneDownload] = await Promise.all([
    page.waitForEvent("download"),
    tagRow(page)
      .getByRole("button", { name: "この実行を JSON で書き出す" })
      .click(),
  ])
  const one = (await readDownload(oneDownload)) as {
    id: string
    results: unknown[]
  }[]
  expect(one).toHaveLength(1)
  expect(one[0]?.id).toBe(tagEntry?.id)
  expect(one[0]?.results).toHaveLength(8)
})

test("行から、その操作の画面へ移動できる", async ({ page }) => {
  await runTagAndBranchCreation(page)
  await openHistoryFromSidebar(page)

  await tagRow(page).getByRole("link", { name: "タグ作成の画面を開く" }).click()

  await expect(page).toHaveURL(/\/tag$/)
})

test("サイドバーとコマンドパレットから実行履歴へ移動できる", async ({
  page,
}) => {
  await page.goto("/")
  await openHistoryFromSidebar(page)

  await page.goto("/")
  await page.keyboard.press("Meta+K")
  await page
    .getByRole("dialog", { name: "コマンドパレット" })
    .getByRole("option", { name: /実行履歴/ })
    .click()

  await expect(page).toHaveURL(/\/history$/)
})

test("30日を超えた記録は出さない", async ({ page }) => {
  const thirtyOneDaysAgo = new Date(
    Date.now() - 31 * 24 * 60 * 60 * 1000,
  ).toISOString()
  await page.goto("/history")
  await page.evaluate(
    ([key, startedAt]) => {
      localStorage.setItem(
        key,
        JSON.stringify([
          {
            id: "old-run",
            operationLabel: "タグ作成",
            startedAt,
            targetCount: 1,
            succeededCount: 1,
            failedCount: 0,
            results: [
              {
                repository: { namespace: "acme-platform", name: "billing-api" },
                succeeded: true,
                artifact: { name: "v1.0.0" },
              },
            ],
          },
        ]),
      )
    },
    [HISTORY_STORAGE_KEY, thirtyOneDaysAgo] as const,
  )

  await page.reload()

  await expect(page.getByText("実行履歴がありません")).toBeVisible()
})
