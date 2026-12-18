import type { ControlClient } from "@git-conductor/fake-platform"
import { expect, test } from "../src/fixtures"
import {
  deselectRepository,
  executeAndWait,
  expectExcluded,
  previewCiRuns,
  repositoryRow,
  retryFailed,
} from "../src/steps"
import { adapterFor, ref, TARGETS } from "../src/targets"

test.use({ connected: true })

const OPERATION = "CI 実行"
const RELEASE_BRANCH = "release/2026-08"

async function startedInputs(control: ControlClient, name: string) {
  const runs = await control.ciRuns("acme-platform", name)
  return runs.at(-1)?.inputs
}

test.beforeEach(async ({ page }) => {
  await page.goto("/ci")
})

test("見出しとナビの項目が出て、列の見出しが接続中のプラットフォームの語になる", async ({
  page,
  target,
}) => {
  const { ciWorkflow, ciRunTerm, ciTargets } = TARGETS[target]

  await expect(
    page.getByRole("heading", { level: 1, name: OPERATION }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: OPERATION, exact: true }),
  ).toHaveAttribute("href", "/ci")

  await previewCiRuns(page, { workflow: ciWorkflow, targets: ciTargets })
  await expect(
    page.getByRole("columnheader", { name: `直近の${ciRunTerm}` }),
  ).toBeVisible()
})

test("プレビュー前に、選択中のリポジトリのデフォルトブランチと直近の CI が並び、選択に追従する", async ({
  page,
  target,
}) => {
  const { ciRunTerm, ciRunLinkPath } = TARGETS[target]
  const list = page.getByRole("region", { name: "プレビュー" })
  await expect(
    list.getByRole("columnheader", { name: "デフォルトブランチ" }),
  ).toBeVisible()
  await expect(
    list.getByRole("columnheader", { name: `直近の${ciRunTerm}` }),
  ).toBeVisible()

  const succeeded = repositoryRow(page, "billing-api")
  await expect(succeeded).toContainText("main")
  await expect(succeeded.getByRole("link", { name: "成功" })).toHaveAttribute(
    "href",
    new RegExp(ciRunLinkPath),
  )
  await expect(repositoryRow(page, "auth-service")).toContainText("失敗")
  await expect(list).not.toContainText("選択外")

  await deselectRepository(page, "billing-api")

  await expect(repositoryRow(page, "billing-api")).toContainText("選択外 1 件")
})

test("ワークフローの入力欄は、入力が要るプラットフォームでだけ出て必須になる", async ({
  page,
  target,
}) => {
  const workflow = page.getByLabel("ワークフロー(必須)")
  const preview = page.getByRole("button", { name: "プレビューを作成" })

  if (TARGETS[target].ciWorkflow === undefined) {
    await expect(workflow).toHaveCount(0)
    await expect(preview).toBeEnabled()
    return
  }
  await expect(workflow).toBeVisible()
  await expect(preview).toBeDisabled()
  await workflow.fill("ci.yml")
  await expect(preview).toBeEnabled()
})

test("プレビューが、直近の CI と、ワークフローの無いリポジトリを出す", async ({
  page,
  target,
}) => {
  const { ciWorkflow, ciTargets, ciRunLinkPath } = TARGETS[target]
  await previewCiRuns(page, { workflow: ciWorkflow, targets: ciTargets })

  const succeeded = repositoryRow(page, "billing-api")
  await expect(succeeded).toContainText("成功")
  await expect(succeeded.getByRole("link", { name: "成功" })).toHaveAttribute(
    "href",
    new RegExp(ciRunLinkPath),
  )
  await expect(repositoryRow(page, "auth-service")).toContainText("失敗")
  await expect(repositoryRow(page, "notification-worker")).toContainText(
    "実行中",
  )
  await expect(repositoryRow(page, "search-indexer")).toContainText("実行なし")

  const noWorkflow = repositoryRow(page, "web-console")
  if (ciWorkflow === undefined) {
    await expect(noWorkflow).toContainText("対象")
    await expect(noWorkflow).not.toContainText("ワークフローがありません")
  } else {
    await expectExcluded(noWorkflow, `ワークフローがありません: ${ciWorkflow}`)
  }
})

test("プレビューが、ブランチの無いリポジトリを対象外にする", async ({
  page,
  target,
}) => {
  const { ciWorkflow, ciReleaseTargets } = TARGETS[target]
  await previewCiRuns(page, {
    branch: RELEASE_BRANCH,
    workflow: ciWorkflow,
    targets: ciReleaseTargets,
  })

  await expectExcluded(
    repositoryRow(page, "billing-api"),
    `ブランチがありません: ${RELEASE_BRANCH}`,
  )
  await expect(repositoryRow(page, "payment-gateway")).toContainText("対象")
})

test("キーが空で値がある入力の行は、プレビューを作れない", async ({
  page,
  target,
}) => {
  const workflow = TARGETS[target].ciWorkflow
  if (workflow !== undefined)
    await page.getByLabel("ワークフロー(必須)").fill(workflow)
  const preview = page.getByRole("button", { name: "プレビューを作成" })

  await page.getByRole("button", { name: "入力を追加" }).click()
  await page.getByLabel("入力 1 の値").fill("stg")
  await expect(page.getByText("キーが空の行があります")).toBeVisible()
  await expect(preview).toBeDisabled()

  await page.getByLabel("入力 1 のキー").fill("ENV")
  await expect(preview).toBeEnabled()

  await page.getByRole("button", { name: "入力 1 を削除" }).click()
  await expect(page.getByLabel("入力 1 のキー")).toHaveCount(0)
  await expect(preview).toBeEnabled()
})

test("実行すると開始した CiRun へのリンクを表示し、CiInput が渡り、直後のプレビューで直近として読める", async ({
  page,
  target,
  controlClient,
}) => {
  const { ciWorkflow, ciTargets, ciStartLinkPath } = TARGETS[target]
  const adapter = adapterFor(target)
  expect(
    await adapter.findLatestCiRun(ref("search-indexer"), "main"),
  ).toBeUndefined()

  await page.getByRole("button", { name: "入力を追加" }).click()
  await page.getByLabel("入力 1 のキー").fill("ENV")
  await page.getByLabel("入力 1 の値").fill("stg")
  await previewCiRuns(page, { workflow: ciWorkflow, targets: ciTargets })

  const progress = await executeAndWait(
    page,
    `${ciTargets} 件で CI を実行`,
    "CI 実行が完了",
  )
  await expect(progress).toContainText(`成功 ${ciTargets - 2} 件`)
  await expect(progress).toContainText("失敗 2 件")
  const started = repositoryRow(page, "search-indexer")
  await expect(started).toContainText("開始済み")
  await expect(started.getByRole("link", { name: "main" })).toHaveAttribute(
    "href",
    new RegExp(ciStartLinkPath),
  )
  await expect(repositoryRow(page, "payment-gateway")).toContainText(
    "CI の実行を開始する権限がありません(トークンの権限を確認してください)",
  )
  await expect(repositoryRow(page, "inventory-api")).toContainText(
    "CI の実行を開始できません(CI の設定が手動での開始を許可していません)",
  )

  expect(
    await adapter.findLatestCiRun(ref("search-indexer"), "main"),
  ).toMatchObject({ status: "waiting" })
  expect(await startedInputs(controlClient, "search-indexer")).toEqual({
    ENV: "stg",
  })

  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(repositoryRow(page, "search-indexer")).toContainText("待機中")
})

test("失敗分のみを再実行でき、前回の実行に残る", async ({ page, target }) => {
  const { ciWorkflow, ciTargets } = TARGETS[target]
  await previewCiRuns(page, { workflow: ciWorkflow, targets: ciTargets })
  await executeAndWait(page, `${ciTargets} 件で CI を実行`, "CI 実行が完了")

  await retryFailed(page, 2)

  await expect(repositoryRow(page, "search-indexer")).toContainText("開始済み")
  await expect(repositoryRow(page, "payment-gateway")).toContainText("失敗")
})
