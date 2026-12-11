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

export async function previewTags(page: Page): Promise<void> {
  await page.getByLabel("対象ブランチ").fill("main")
  await page.getByLabel("タグ名のパターン").fill("v{next-patch}")
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: "8 件にタグを作成" }),
  ).toBeVisible()
}

export async function previewBranches(page: Page): Promise<void> {
  await page.getByLabel("元ブランチ").fill("main")
  await page.getByLabel("ブランチ名のパターン").fill("release/2026-07")
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: "10 件にブランチを作成" }),
  ).toBeVisible()
}
