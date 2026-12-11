import type { PlatformKind } from "@git-bulk-maestro/core"
import { FAKE_PLATFORM_TOKEN } from "@git-bulk-maestro/fake-platform"
import { expect, type Locator, type Page } from "@playwright/test"
import { TARGETS } from "./targets"

export async function connectThroughScreen(
  page: Page,
  target: PlatformKind,
): Promise<void> {
  await page.goto("/connection")
  await page.getByRole("radio", { name: TARGETS[target].platformRadio }).check()
  await page.getByLabel("ホスト URL").fill(TARGETS[target].host)
  await page.getByLabel("アクセストークン").fill(FAKE_PLATFORM_TOKEN)
  const test = page.getByRole("button", { name: "接続テストを実行" })
  await expect(test).toBeEnabled()
  await test.click()
  await expect(
    page.getByRole("alert").filter({ hasText: "接続に成功しました" }),
  ).toBeVisible()
  await page.getByRole("button", { name: "保存する" }).click()
  await expect(
    page.getByRole("status").filter({ hasText: "保存しました" }),
  ).toBeVisible()
}

/** 行の状態の文言は画面幅で DOM に2つ出るので、`toContainText` で検証する。 */
export function repositoryRow(page: Page, name: string): Locator {
  return page.getByRole("row").filter({ hasText: name })
}

/** `targets` は、選択を変えたときの対象の件数。既定は全リポジトリを選択したときの 8。 */
export async function previewTags(page: Page, targets = 8): Promise<void> {
  await page.getByLabel("対象ブランチ").fill("main")
  await page.getByLabel("タグ名のパターン").fill("v{next-patch}")
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: `${targets} 件にタグを作成` }),
  ).toBeVisible()
}

/** ヘッダーの対象のピル。名前は「対象の選択: <Namespace> 8 / 12 リポジトリ」の形。 */
export function selectionPill(page: Page): Locator {
  return page.getByRole("button", { name: /^対象の選択:/ })
}

export function selectionPanel(page: Page): Locator {
  return page.getByRole("dialog", { name: "リポジトリの選択" })
}

export async function openSelectionPanel(page: Page): Promise<Locator> {
  await selectionPill(page).click()
  const panel = selectionPanel(page)
  await expect(panel).toBeVisible()
  return panel
}

export async function closeSelectionPanel(page: Page): Promise<void> {
  await selectionPanel(page).getByRole("button", { name: "完了" }).click()
  await expect(selectionPanel(page)).toBeHidden()
}

export async function chooseNamespace(
  page: Page,
  target: PlatformKind,
  name: string,
): Promise<void> {
  const panel = await openSelectionPanel(page)
  await panel
    .getByRole("button", {
      name: `${TARGETS[target].namespaceLabel}を切り替える`,
    })
    .click()
  await panel.getByRole("button", { name: new RegExp(`^${name} `) }).click()
  await closeSelectionPanel(page)
}

export async function previewBranches(page: Page, targets = 10): Promise<void> {
  await page.getByLabel("元ブランチ").fill("main")
  await page.getByLabel("ブランチ名のパターン").fill("release/2026-07")
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: `${targets} 件にブランチを作成` }),
  ).toBeVisible()
}

/**
 * 既定は、`main` を持ちデフォルトブランチが `main` でない種データの 1 件(`mobile-bff`)が対象。
 * `release/2026-08` は 3 件(うち `payment-gateway` は書き込みの権限が無い)。
 */
export async function previewDefaultBranch(
  page: Page,
  options: { branch?: string; targets?: number } = {},
): Promise<void> {
  const { branch = "main", targets = 1 } = options
  await page.getByLabel("新しいデフォルトブランチ").fill(branch)
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", {
      name: `${targets} 件のデフォルトブランチを変更`,
    }),
  ).toBeVisible()
}

/**
 * ブランチとワークフローを入れてプレビューを作り、実行ボタンが出るのを待つ。`workflow` は
 * ワークフローの入力欄がある(= 入力が要る)プラットフォームだけに渡す。`targets` は対象の件数。
 */
export async function previewCiRuns(
  page: Page,
  options: { branch?: string; workflow?: string | undefined; targets: number },
): Promise<void> {
  if (options.branch !== undefined) {
    await page.getByLabel("ブランチ", { exact: true }).fill(options.branch)
  }
  if (options.workflow !== undefined) {
    await page.getByLabel("ワークフロー(必須)").fill(options.workflow)
  }
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: `${options.targets} 件で CI を実行` }),
  ).toBeVisible()
}

export function confirmationDialog(page: Page): Locator {
  return page.getByRole("dialog", {
    name: "デフォルトブランチ変更を実行しますか",
  })
}

/** 既定は、`release/2026-08` を持つ偽プラットフォームの種データで対象になる 2 件。 */
export async function previewChangeRequests(
  page: Page,
  options: { source?: string; draft?: boolean; targets?: number } = {},
): Promise<void> {
  const { source = "release/2026-08", draft = false, targets = 2 } = options
  // プレースホルダのチップの名前にも「ソースブランチ」を含むので、入力欄は名前の全体で引く。
  await page.getByLabel("ソースブランチ", { exact: true }).fill(source)
  await page
    .getByLabel("タイトルのパターン", { exact: true })
    .fill("Merge {source} into {target}")
  await page.getByLabel("説明", { exact: true }).fill("{date} はそのまま")
  if (draft) {
    await page.getByRole("checkbox", { name: "下書きとして作成" }).check()
  }
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: `${targets} 件に変更リクエストを作成` }),
  ).toBeVisible()
}
