import type { PlatformKind } from "@git-bulk-maestro/core"
import { FAKE_PLATFORM_TOKEN } from "@git-bulk-maestro/fake-platform"
import { expect, type Locator, type Page } from "@playwright/test"
import { FAKE_PLATFORM_ORIGIN } from "./origins"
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

export function previewCounts(page: Page): Locator {
  return page
    .getByRole("region", { name: "プレビュー" })
    .getByRole("definition")
}

export async function expectExcluded(
  row: Locator,
  reason: string,
): Promise<void> {
  await expect(row).toContainText("対象外")
  await expect(row).toContainText(reason)
}

/** GitHub は `/orgs/acme-platform/repos`、GitLab は `/groups/acme-platform/projects`。 */
export function isRepositoryListRequest(url: URL): boolean {
  return (
    url.origin === FAKE_PLATFORM_ORIGIN &&
    /\/orgs\/acme-platform\/repos$|\/groups\/acme-platform\/projects$/.test(
      url.pathname,
    )
  )
}

/**
 * 偽プラットフォームへの、タグ一覧の要求か(`page.route` の判定に使う)。`repository` を渡すと
 * そのリポジトリの要求だけ、省略すると全リポジトリの要求。
 * GitHub は `.../repos/<ns>/<repository>/tags`、GitLab は `.../<ns>%2F<repository>/repository/tags`。
 */
export function isTagListRequest(url: URL, repository?: string): boolean {
  if (url.origin !== FAKE_PLATFORM_ORIGIN) return false
  const path = decodeURIComponent(url.pathname)
  const name = repository ?? "[^/]+"
  return new RegExp(`/${name}/(repository/)?tags$`).test(path)
}

/** GitHub は `/actions/runs`、GitLab は `/pipelines`(ダッシュボードの直近の CI の取得)。 */
export function isCiRunListRequest(url: URL): boolean {
  return (
    url.origin === FAKE_PLATFORM_ORIGIN &&
    /\/actions\/runs$|\/pipelines$/.test(decodeURIComponent(url.pathname))
  )
}

/** 最新タグと直近の CI の取得の要求(OPTIONS を除く)の本数を数える。 */
export function countExtrasRequests(page: Page): { count: () => number } {
  let count = 0
  page.on("request", (request) => {
    if (request.method() === "OPTIONS") return
    const url = new URL(request.url())
    if (isTagListRequest(url) || isCiRunListRequest(url)) count += 1
  })
  return { count: () => count }
}

/** `names` のリポジトリ(省略すると全リポジトリ)のタグ一覧の応答を保留する。返した関数を呼ぶと保留を解く。 */
export async function holdTagRequests(
  page: Page,
  names?: readonly string[],
): Promise<() => void> {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    (url) =>
      names === undefined
        ? isTagListRequest(url)
        : names.some((name) => isTagListRequest(url, name)),
    async (route) => {
      await gate
      await route.continue().catch(() => undefined)
    },
  )
  return release
}

/** `name` のリポジトリのタグ一覧を 500 で失敗させる(CORS の事前確認は通す)。 */
export async function failTagRequests(page: Page, name: string): Promise<void> {
  await page.route(
    (url) => isTagListRequest(url, name),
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

/** `targets` は、選択を変えたときの対象の件数。既定は全リポジトリを選択したときの 8。 */
export async function previewTags(page: Page, targets = 8): Promise<void> {
  await page.getByLabel("対象ブランチ").fill("main")
  await page.getByLabel("タグ名のパターン").fill("v{next-patch}")
  await page.getByRole("button", { name: "プレビューを作成" }).click()
  await expect(
    page.getByRole("button", { name: `${targets} 件にタグを作成` }),
  ).toBeVisible()
}

export function dashboardNamespaceSwitch(
  page: Page,
  target: PlatformKind,
): Locator {
  return page.getByRole("group", {
    name: TARGETS[target].namespaceLabel,
    exact: true,
  })
}

/** 一括操作と確認の7画面で、`lg` 以上の幅のとき本文の右に出る固定パネル。 */
export function targetPanel(page: Page): Locator {
  return page.getByRole("complementary", { name: "対象リポジトリ" })
}

export function targetSummary(page: Page): Locator {
  return page.getByRole("region", { name: "対象リポジトリの要約" })
}

export function selectionPanel(page: Page): Locator {
  return page.getByRole("dialog", { name: "リポジトリの選択" })
}

const LG_WIDTH = 1024

/** 選択を操作する面。ダッシュボードは行と見出しの右の切替、7画面は幅で固定パネルかシート。 */
function selectionSurface(page: Page): "dashboard" | "panel" | "sheet" {
  if (new URL(page.url()).pathname === "/") return "dashboard"
  return (page.viewportSize()?.width ?? LG_WIDTH) >= LG_WIDTH
    ? "panel"
    : "sheet"
}

/** 固定パネル(広い幅)か、開いたシート(狭い幅)を返す。ダッシュボードには無い。 */
export async function openSelectionPanel(page: Page): Promise<Locator> {
  switch (selectionSurface(page)) {
    case "dashboard":
      throw new Error("ダッシュボードには選択のパネルが無い")
    case "panel":
      return targetPanel(page)
    case "sheet": {
      await targetSummary(page)
        .getByRole("button", { name: "選択を変更", exact: true })
        .click()
      const panel = selectionPanel(page)
      await expect(panel).toBeVisible()
      return panel
    }
  }
}

export async function closeSelectionPanel(page: Page): Promise<void> {
  if (selectionSurface(page) !== "sheet") return
  await selectionPanel(page).getByRole("button", { name: "完了" }).click()
  await expect(selectionPanel(page)).toBeHidden()
}

export async function deselectRepository(
  page: Page,
  name: string,
): Promise<void> {
  if (selectionSurface(page) === "dashboard") {
    await page
      .getByRole("checkbox", { name: new RegExp(`/${name} を選択$`) })
      .uncheck()
    return
  }
  const panel = await openSelectionPanel(page)
  await panel
    .getByRole("checkbox", { name: new RegExp(`^${name}( |$)`) })
    .uncheck()
  await closeSelectionPanel(page)
}

export async function chooseNamespace(
  page: Page,
  target: PlatformKind,
  name: string,
): Promise<void> {
  const switchLabel = `${TARGETS[target].namespaceLabel}を切り替える`
  const option = (scope: Page | Locator) =>
    scope.getByRole("button", { name: new RegExp(`^${name} `) })

  if (selectionSurface(page) === "dashboard") {
    await dashboardNamespaceSwitch(page, target)
      .getByRole("button", { name: switchLabel })
      .click()
    await option(page).click()
    return
  }
  const panel = await openSelectionPanel(page)
  await panel.getByRole("button", { name: switchLabel }).click()
  await option(panel).click()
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

export function progressRegion(page: Page): Locator {
  return page.getByRole("region", { name: "実行の進行状況" })
}

export async function executeAndWait(
  page: Page,
  button: string,
  done: string,
): Promise<Locator> {
  await page.getByRole("button", { name: button }).click()
  const progress = progressRegion(page)
  await expect(progress).toContainText(done)
  return progress
}

/** 再実行しても全件が再び失敗する場面(成功 0 件)専用。 */
export async function retryFailed(page: Page, failed: number): Promise<void> {
  const progress = progressRegion(page)
  await progress
    .getByRole("button", { name: `失敗分のみ再実行(${failed} 件)` })
    .click()

  await expect(progress).toContainText("成功 0 件")
  await expect(progress).toContainText(`失敗 ${failed} 件`)
  const previous = page.getByRole("region", { name: "前回の実行" })
  await expect(previous).toContainText(`対象 ${failed} 件`)
  await expect(previous).toContainText("成功 0 件")
  await expect(previous).toContainText(`失敗 ${failed} 件`)
}

/**
 * タグ作成(8 件・成功 6 件・失敗 2 件)とブランチ作成(10 件)を、この順に実行する。
 * 実行履歴に2件が残る。狭い幅ではサイドバーが閉じているので、画面は URL で移動する
 * (履歴は `localStorage` に残る)。
 */
export async function runTagAndBranchCreation(page: Page): Promise<void> {
  await page.goto("/tag")
  await previewTags(page)
  await executeAndWait(page, "8 件にタグを作成", "タグ作成が完了")

  await page.goto("/branch")
  await previewBranches(page)
  const progress = await executeAndWait(
    page,
    "10 件にブランチを作成",
    "ブランチ作成が完了",
  )
  // 進行状況は画面の隅に重なり、履歴の行の右端のボタンを覆うので閉じておく。
  await progress.getByRole("button", { name: "実行結果を閉じる" }).click()
  await expect(progress).toBeHidden()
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

export type DiffRefChoice =
  | "@default"
  | "@latest-tag"
  | { name: string }
  | { latestTagContaining: string }

export function diffReportRegion(page: Page): Locator {
  return page.getByRole("region", { name: "差分レポート" })
}

export async function chooseDiffRef(
  page: Page,
  side: "比較元" | "比較先",
  choice: DiffRefChoice,
): Promise<void> {
  const group = page.getByRole("radiogroup", { name: `${side}の種類` })
  if (typeof choice === "string") {
    await group.getByRole("radio", { name: new RegExp(choice) }).check()
    return
  }
  if ("latestTagContaining" in choice) {
    await group.getByRole("radio", { name: /@latest-tag/ }).check()
    await page
      .getByLabel(`${side}のタグ名に含む文字列(任意)`)
      .fill(choice.latestTagContaining)
    return
  }
  await group.getByRole("radio", { name: "ブランチ", exact: true }).check()
  await page.getByLabel(`${side}のブランチ名`).fill(choice.name)
}

/**
 * 比較元と比較先を選んでレポートを作り、表が出るのを待つ。指定しない側は既定
 * (比較元 `@latest-tag`・比較先 `@default`)のまま。結果が出ている状態で呼ばない
 * (入力を変えると結果が消えるので、変えた直後なら表が消えてから出るのを待てる)。
 */
export async function buildDiffReport(
  page: Page,
  options: { base?: DiffRefChoice; head?: DiffRefChoice } = {},
): Promise<void> {
  if (options.base !== undefined) {
    await chooseDiffRef(page, "比較元", options.base)
  }
  if (options.head !== undefined) {
    await chooseDiffRef(page, "比較先", options.head)
  }
  await page.getByRole("button", { name: "レポートを作成" }).click()
  await expect(
    diffReportRegion(page).getByRole("columnheader", { name: "リポジトリ" }),
  ).toBeVisible()
}

/**
 * 既定の指定(`@latest-tag` → `@default`)で作ったときの、`acme-platform` の12リポジトリの内訳。
 * 種データから数えた値で、差分あり・差分なし・比較できない(タグが無い、または semver のタグが無い)。
 */
export const DIFF_DEFAULT_COUNTS = ["9", "1", "2"] as const

export function searchResultRegion(page: Page): Locator {
  return page.getByRole("region", { name: "検索結果" })
}

export type SearchOptions = {
  /** 既定は部分一致。 */
  mode?: "regex"
  type?: "ブランチ" | "タグ"
}

/** 検索語と条件を入れて「検索」を押す。結果を待たない(誤りの確認でも使うため)。 */
export async function submitSearch(
  page: Page,
  query: string,
  options: SearchOptions = {},
): Promise<void> {
  if (options.mode !== undefined) {
    await page
      .getByRole("radiogroup", { name: "照合方法" })
      .getByRole("radio", { name: /正規表現/ })
      .check()
  }
  if (options.type !== undefined) {
    await page
      .getByRole("radiogroup", { name: "種別" })
      .getByRole("radio", { name: options.type, exact: true })
      .check()
  }
  await page.getByLabel("検索語").fill(query)
  await page.getByRole("button", { name: "検索", exact: true }).click()
}

/** 検索して、結果の表が出るのを待つ。結果が出ている状態で呼ばない。 */
export async function searchRefs(
  page: Page,
  query: string,
  options: SearchOptions = {},
): Promise<void> {
  await submitSearch(page, query, options)
  await expect(
    searchResultRegion(page).getByRole("columnheader", { name: "リポジトリ" }),
  ).toBeVisible()
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

/** `scope` を渡すとその要素の中だけ、省略すると文書全体のアニメーションを待つ。 */
export async function waitForAnimations(
  page: Page,
  scope?: Locator,
): Promise<void> {
  await (scope ?? page.locator(":root")).evaluate(
    (element, whole) =>
      Promise.allSettled(
        (whole ? document : element)
          .getAnimations()
          .filter((a) =>
            Number.isFinite(a.effect?.getComputedTiming().endTime ?? 0),
          )
          .map((a) => a.finished),
      ),
    scope === undefined,
  )
}
