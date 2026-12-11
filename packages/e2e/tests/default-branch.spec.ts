import { expect, test } from "../src/fixtures"
import {
  confirmationDialog,
  previewDefaultBranch,
  repositoryRow,
} from "../src/steps"
import { adapterFor } from "../src/targets"

test.use({ connected: true })

const PHRASE = "change-default"

const NAMESPACE = {
  kind: "organization",
  path: "acme-platform",
  label: "acme-platform",
} as const

async function defaultBranchOf(
  adapter: ReturnType<typeof adapterFor>,
  name: string,
): Promise<string | undefined> {
  const report = await adapter.listRepositories(NAMESPACE)
  for (const outcome of report.outcomes) {
    if (outcome.status === "fulfilled" && outcome.repository.name === name) {
      return outcome.value.defaultBranch
    }
  }
  return undefined
}

test.beforeEach(async ({ page }) => {
  await page.goto("/default-branch")
})

test("プレビューが、既にデフォルトのブランチと、ブランチの無いリポジトリを対象外にする", async ({
  page,
}) => {
  await previewDefaultBranch(page)

  await expect(
    page.getByRole("region", { name: "プレビュー" }).getByRole("definition"),
  ).toHaveText(["1", "11"])
  await expect(repositoryRow(page, "mobile-bff")).toContainText("対象")
  await expect(repositoryRow(page, "mobile-bff")).toContainText("develop")
  await expect(repositoryRow(page, "billing-api")).toContainText(
    "既にデフォルトブランチです: main",
  )
  await expect(repositoryRow(page, "legacy-importer")).toContainText(
    "ブランチがありません: main",
  )
})

test("確認のタイプ入力が一致するまで実行できず、一致すると変更され、ダッシュボードにも反映される", async ({
  page,
  target,
}) => {
  const adapter = adapterFor(target)
  expect(await defaultBranchOf(adapter, "mobile-bff")).toBe("develop")
  await previewDefaultBranch(page)

  await page
    .getByRole("button", { name: "1 件のデフォルトブランチを変更" })
    .click()

  const dialog = confirmationDialog(page)
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText("1 件")
  await expect(dialog).toContainText("develop → main")
  const input = dialog.getByRole("textbox")
  await expect(input).toBeFocused()
  const execute = dialog.getByRole("button", { name: "1 件に実行" })
  await expect(execute).toBeDisabled()

  await input.fill(PHRASE.slice(0, -1))
  await expect(execute).toBeDisabled()
  await input.fill(` ${PHRASE}`)
  await expect(execute).toBeDisabled()
  await input.fill(PHRASE)
  await expect(execute).toBeEnabled()
  await execute.click()

  await expect(dialog).toBeHidden()
  await expect(
    page.getByRole("region", { name: "実行の進行状況" }),
  ).toContainText("デフォルトブランチ変更が完了")
  await expect(repositoryRow(page, "mobile-bff")).toContainText("変更済み")
  await expect(page.locator("[data-execute-bar]")).toContainText(
    "もう一度実行するには",
  )
  expect(await defaultBranchOf(adapter, "mobile-bff")).toBe("main")

  await page.goto("/")
  const row = repositoryRow(page, "mobile-bff")
  await expect(row).toContainText("main")
  await expect(row).not.toContainText("develop")
})

test("権限の無いリポジトリでは失敗し、失敗分のみの再実行でも同じ確認が出る", async ({
  page,
  target,
}) => {
  const adapter = adapterFor(target)
  await previewDefaultBranch(page, { branch: "release/2026-08", targets: 3 })

  await page
    .getByRole("button", { name: "3 件のデフォルトブランチを変更" })
    .click()
  const dialog = confirmationDialog(page)
  await dialog.getByRole("textbox").fill(PHRASE)
  await dialog.getByRole("button", { name: "3 件に実行" }).click()

  const progress = page.getByRole("region", { name: "実行の進行状況" })
  await expect(progress).toContainText("デフォルトブランチ変更が完了")
  await expect(progress).toContainText("成功 2 件")
  await expect(progress).toContainText("失敗 1 件")
  await expect(repositoryRow(page, "payment-gateway")).toContainText(
    "デフォルトブランチを変更する権限がありません(トークンの権限を確認してください)",
  )
  expect(await defaultBranchOf(adapter, "payment-gateway")).toBe("main")
  expect(await defaultBranchOf(adapter, "admin-portal")).toBe("release/2026-08")

  await progress.getByRole("button", { name: "失敗分のみ再実行(1 件)" }).click()

  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText("1 件")
  const execute = dialog.getByRole("button", { name: "1 件に実行" })
  await expect(execute).toBeDisabled()
  await dialog.getByRole("textbox").fill(PHRASE)
  await execute.click()

  await expect(dialog).toBeHidden()
  await expect(progress).toContainText("成功 0 件")
  await expect(progress).toContainText("失敗 1 件")
})

test("Esc で閉じると実行されず、フォーカスが元のボタンへ戻る", async ({
  page,
  target,
}) => {
  await previewDefaultBranch(page)
  const trigger = page.getByRole("button", {
    name: "1 件のデフォルトブランチを変更",
  })
  await trigger.click()
  const dialog = confirmationDialog(page)
  await expect(dialog).toBeVisible()

  await page.keyboard.press("Escape")

  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  await expect(trigger).toBeEnabled()
  expect(await defaultBranchOf(adapterFor(target), "mobile-bff")).toBe(
    "develop",
  )
})
