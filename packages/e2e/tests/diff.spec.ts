import { readFile } from "node:fs/promises"
import { shortSha } from "@git-bulk-maestro/core"
import { expect, test } from "../src/fixtures"
import {
  buildDiffReport,
  chooseNamespace,
  closeSelectionPanel,
  DIFF_DEFAULT_COUNTS,
  deselectRepository,
  diffReportRegion,
  expectNoHorizontalOverflow,
  openSelectionPanel,
  repositoryRow,
  waitForAnimations,
} from "../src/steps"
import { adapterFor, ref, TARGETS } from "../src/targets"

test.use({ connected: true })

test.beforeEach(async ({ page }) => {
  await page.goto("/diff")
})

test("見出しとナビの項目が出て、作る前は案内を出す", async ({ page }) => {
  await expect(
    page.getByRole("heading", { level: 1, name: "差分レポート" }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "差分レポート", exact: true }),
  ).toHaveAttribute("href", "/diff")
  await expect(diffReportRegion(page)).toContainText("まだレポートがありません")
})

test("既定の指定で、未リリースの変更・差分なし・比較できないリポジトリを出す", async ({
  page,
  target,
}) => {
  await buildDiffReport(page)

  const region = diffReportRegion(page)
  await expect(region.getByRole("definition")).toHaveText([
    ...DIFF_DEFAULT_COUNTS,
  ])

  const changed = repositoryRow(page, "billing-api")
  await expect(changed).toContainText("v1.1.0 → main")
  await expect(changed).toContainText("3")
  await expect(changed).toContainText("差分あり")
  await expect(changed.getByRole("link")).toHaveAttribute(
    "href",
    new RegExp(TARGETS[target].compareLinkPath),
  )

  await expect(repositoryRow(page, "auth-service")).toContainText("差分なし")
  const unavailable = repositoryRow(page, "inventory-api")
  await expect(unavailable).toContainText("比較できない")
  await expect(unavailable).toContainText("タグがありません")
  await expect(repositoryRow(page, "report-batch")).toContainText(
    "プレリリースでない semver のタグがありません",
  )
  await expect(repositoryRow(page, "mobile-bff")).toContainText(
    "v0.8.0 → develop",
  )
})

test("行を開くと、コミットの短い SHA・1行目・作者が出る", async ({
  page,
  target,
}) => {
  const comparison = await adapterFor(target).compareRefs(
    ref("billing-api"),
    "v1.1.0",
    "main",
  )
  await buildDiffReport(page)

  const region = diffReportRegion(page)
  await expect(region).not.toContainText("Change 6")
  await region
    .getByRole("button", { name: "acme-platform/billing-api のコミットを開く" })
    .click()

  for (const commit of comparison.commits) {
    await expect(region).toContainText(shortSha(commit.sha))
    await expect(region).toContainText(commit.title)
  }
  await expect(region).toContainText("Demo User")

  await region
    .getByRole("button", {
      name: "acme-platform/billing-api のコミットを閉じる",
    })
    .click()
  await expect(region).not.toContainText("Change 6")
})

test("「差分ありだけを表示」で、差分なしと比較できない行が消える", async ({
  page,
}) => {
  await buildDiffReport(page)
  const region = diffReportRegion(page)

  await region.getByRole("checkbox", { name: "差分ありだけを表示" }).check()
  await expect(repositoryRow(page, "billing-api")).toBeVisible()
  await expect(repositoryRow(page, "auth-service")).toHaveCount(0)
  await expect(repositoryRow(page, "inventory-api")).toHaveCount(0)

  await region.getByRole("checkbox", { name: "差分ありだけを表示" }).uncheck()
  await expect(repositoryRow(page, "auth-service")).toBeVisible()
})

test("ブランチ名の指定は完全一致で解決し、無いブランチは比較できない結果になる", async ({
  page,
}) => {
  const build = page.getByRole("button", { name: "レポートを作成" })

  await page
    .getByRole("radiogroup", { name: "比較先の種類" })
    .getByRole("radio", { name: "ブランチ", exact: true })
    .check()
  await expect(page.getByText("名前を入力してください")).toBeVisible()
  await expect(build).toBeDisabled()

  await buildDiffReport(page, {
    base: "@default",
    head: { name: "release/2026-08" },
  })
  const region = diffReportRegion(page)
  await expect(repositoryRow(page, "web-console")).toContainText(
    "main → release/2026-08",
  )
  await expect(repositoryRow(page, "admin-portal")).toContainText("2")
  const missingRef = repositoryRow(page, "inventory-api")
  await expect(missingRef).toContainText("比較できない")
  await expect(missingRef).toContainText(
    "ブランチがありません: release/2026-08",
  )
  await expect(region.getByRole("definition")).toHaveText(["3", "0", "9"])

  await buildDiffReport(page, { base: { name: "v1.0.0" }, head: "@default" })
  const tagOnly = repositoryRow(page, "billing-api")
  await expect(tagOnly).toContainText("比較できない")
  await expect(tagOnly).toContainText("ブランチがありません: v1.0.0")
})

test("最新タグに文字列を入れると、名前に含むタグのうちコミット日時が最新のタグと比べる", async ({
  page,
  controlClient,
}) => {
  // 名前の大きい build-20260601 を古いコミット、小さい build-20260515 を新しいコミットに置き、
  // 名前ではなく日時で選ぶことを確かめる。
  const created = await controlClient.addRepository("acme-platform", {
    name: "build-tools",
    defaultBranch: "main",
    history: ["init", "first build", "second build", "after builds"],
    tags: { "build-20260601": 2, "build-20260515": 3 },
  })
  expect(created.status).toBe(201)
  await page.reload()

  const panel = await openSelectionPanel(page)
  await panel.getByRole("checkbox", { name: /^build-tools( |$)/ }).check()
  await closeSelectionPanel(page)

  await buildDiffReport(page, { base: { latestTagContaining: "build" } })

  const matched = repositoryRow(page, "build-tools")
  await expect(matched).toContainText("build-20260515 → main")
  await expect(matched).toContainText("差分あり")
  const unmatched = repositoryRow(page, "billing-api")
  await expect(unmatched).toContainText("比較できない")
  await expect(unmatched).toContainText("名前に「build」を含むタグがありません")
})

test("Markdown をクリップボードへコピーできる", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await buildDiffReport(page)

  await page.getByRole("button", { name: "Markdown をコピー" }).click()
  await expect(
    page.getByRole("status").filter({ hasText: "コピーしました" }),
  ).toBeVisible()

  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain("# 差分レポート")
  expect(copied).toContain("比較: `@latest-tag` → `@default`")
  expect(copied).toContain("## acme-platform/billing-api")
  expect(copied).toContain("- acme-platform/inventory-api: 比較できない")
})

test("Markdown と CSV をダウンロードできる", async ({ page, target }) => {
  const comparison = await adapterFor(target).compareRefs(
    ref("billing-api"),
    "v1.1.0",
    "main",
  )
  await buildDiffReport(page)

  const [markdownDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Markdown をダウンロード" }).click(),
  ])
  expect(markdownDownload.suggestedFilename()).toBe("gbm-diff.md")
  const markdown = await readFile(await markdownDownload.path(), "utf8")
  expect(markdown).toContain("## acme-platform/billing-api")
  for (const commit of comparison.commits) {
    expect(markdown).toContain(shortSha(commit.sha))
  }

  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "CSV をダウンロード" }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toBe("gbm-diff.csv")
  const csv = await readFile(await csvDownload.path(), "utf8")
  expect(csv.startsWith("リポジトリ,比較元,比較先,SHA,作者,日時,1行目")).toBe(
    true,
  )
  for (const commit of comparison.commits) {
    expect(csv).toContain(
      `acme-platform/billing-api,v1.1.0,main,${commit.sha},Demo User,`,
    )
  }
})

test("入力・選択・Namespace を変えると、結果が消える", async ({
  page,
  target,
}) => {
  const region = diffReportRegion(page)
  const empty = region.getByText("まだレポートがありません")

  await buildDiffReport(page)
  await page
    .getByRole("radiogroup", { name: "比較元の種類" })
    .getByRole("radio", { name: /@default/ })
    .check()
  await expect(empty).toBeVisible()

  await buildDiffReport(page)
  await deselectRepository(page, "billing-api")
  await expect(empty).toBeVisible()

  await buildDiffReport(page)
  await expect(
    region.getByRole("button", { name: "選択外 1 件" }),
  ).toBeVisible()
  await expect(repositoryRow(page, "billing-api")).not.toContainText("差分あり")
  await chooseNamespace(page, target, "acme-labs")
  await expect(empty).toBeVisible()
})

test.describe("狭い画面", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("結果と開いた行が、横にはみ出さない", async ({ page }) => {
    await buildDiffReport(page)
    await diffReportRegion(page)
      .getByRole("button", {
        name: "acme-platform/billing-api のコミットを開く",
      })
      .click()
    await expect(page.getByText("Change 8")).toBeVisible()
    await waitForAnimations(page)

    await expectNoHorizontalOverflow(page)
  })
})
