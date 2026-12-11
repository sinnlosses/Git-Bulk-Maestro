import {
  type BulkOutcome,
  computeRefSearchRow,
  createPlatformAdapter,
  createRefMatcher,
  describeRefSearchStatus,
  type PlatformAdapter,
  parseRefSearchType,
  REF_LIST_LIMIT,
  type RefSearchRow,
  repositoryPath,
  runBulk,
  shortSha,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import { bulkGlobalOptionsOf } from "../bulkWrite"
import { loadConnection } from "../connection"
import {
  commandAction,
  type ExitCode,
  exitCodeForFailures,
  UsageError,
} from "../exitCode"
import { selectTargetRepositories } from "../repositories"
import { printTable } from "../table"

// `PlatformAdapter` のうち `ref search` が使うメソッドをまとめた型。
export type RefSearchAdapter = Pick<
  PlatformAdapter,
  "listNamespaces" | "listRepositories" | "listBranches" | "listAllTags"
>

const DEFAULT_TYPE = "all"

export interface RefSearchParams {
  namespacePath: string | undefined
  reposOption: string | undefined
  concurrency: number
  /** 検索語。 */
  query: string
  /** `--type` の文字列。省略時は `all`。 */
  type: string | undefined
  regex: boolean
  json: boolean
}

function stateOf(row: RefSearchRow): string {
  const status = describeRefSearchStatus(row)
  return row.truncated
    ? `${status}(上限 ${REF_LIST_LIMIT} 件に達したため一部のみ)`
    : status
}

// リポジトリ名は、そのリポジトリの最初の行にだけ出す。
function tableRowsOf(outcome: BulkOutcome<RefSearchRow>): string[][] {
  const name = repositoryPath(outcome.repository)
  if (outcome.status === "rejected") {
    return [[name, `取得失敗: ${outcome.reason}`, "-", "-", "-", "-"]]
  }
  const row = outcome.value
  if (row.matches.length === 0) {
    return [[name, stateOf(row), "-", "-", "-", "-"]]
  }
  return row.matches.map((match, index) => [
    index === 0 ? name : "",
    index === 0 ? stateOf(row) : "",
    match.kind === "branch" ? "ブランチ" : "タグ",
    match.name,
    shortSha(match.commitSha),
    match.webUrl ?? "-",
  ])
}

function jsonRowOf(outcome: BulkOutcome<RefSearchRow>) {
  if (outcome.status === "rejected") {
    return {
      status: outcome.status,
      repository: outcome.repository,
      reason: outcome.reason,
    }
  }
  const row = outcome.value
  return {
    status: outcome.status,
    repository: outcome.repository,
    state: row.status,
    truncated: row.truncated,
    matches: row.matches.map((match) => ({
      kind: match.kind,
      name: match.name,
      commitSha: match.commitSha,
      webUrl: match.webUrl ?? null,
    })),
  }
}

/**
 * `gbm ref search` の本体。一致が無いリポジトリは結果であって失敗ではなく、終了コードに数えない。
 * 取得の失敗(通信・権限)だけが終了コード 2 になる。不正な種別・空の検索語・不正な正規表現は、
 * 一覧を取る前に入力の誤りとして終える。
 */
export async function runRefSearch(
  adapter: RefSearchAdapter,
  params: RefSearchParams,
): Promise<ExitCode> {
  const parsedType = parseRefSearchType(params.type ?? DEFAULT_TYPE)
  if (parsedType.status === "invalid") {
    throw new UsageError(`--type: ${parsedType.message}`)
  }
  const matcher = createRefMatcher(
    params.query,
    params.regex ? "regex" : "partial",
  )
  if (matcher.status === "invalid") throw new UsageError(matcher.message)

  const selection = await selectTargetRepositories(adapter, {
    namespacePath: params.namespacePath,
    reposOption: params.reposOption,
    json: params.json,
  })
  const report = await runBulk(
    selection.repositories,
    (repository) =>
      computeRefSearchRow(
        adapter,
        repository,
        parsedType.type,
        matcher.matches,
      ),
    { concurrency: params.concurrency },
  )

  if (params.json) {
    console.log(
      JSON.stringify({
        namespace: selection.namespace,
        query: params.query,
        type: parsedType.type,
        regex: params.regex,
        succeeded: report.succeeded,
        failed: report.failed,
        repositories: report.outcomes.map(jsonRowOf),
      }),
    )
  } else if (selection.repositories.length === 0) {
    console.log("対象リポジトリがありません。")
  } else {
    printTable([
      ["リポジトリ", "状態", "種別", "名前", "SHA", "リンク"],
      ...report.outcomes.flatMap(tableRowsOf),
    ])
    console.log()
    console.log(`成功: ${report.succeeded} 件 / 失敗: ${report.failed} 件`)
  }
  return exitCodeForFailures(selection.listingFailed + report.failed)
}

interface RefSearchOptions {
  type: string | undefined
  regex: boolean
  json: boolean
}

export default function registerRefCommands(program: Command): void {
  const ref = program.command("ref").description("ブランチとタグ(ref)を扱う")

  ref
    .command("search <query>")
    .description("名前でブランチとタグを、リポジトリを横断して検索する")
    .option(
      "--type <type>",
      `検索する種別(branch・tag・all。既定: ${DEFAULT_TYPE})`,
    )
    .option(
      "--regex",
      "検索語を JavaScript の正規表現として照合する(既定は大文字と小文字を区別しない部分一致)",
      false,
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .addHelpText(
      "after",
      "\n例:\n  gbm ref search release/2026-07 --type branch\n  gbm ref search '^v1\\.' --regex",
    )
    .action(
      commandAction(async (query: string, options: RefSearchOptions) => {
        const global = bulkGlobalOptionsOf(program)
        return runRefSearch(createPlatformAdapter(loadConnection()), {
          namespacePath: global.namespacePath,
          reposOption: global.reposOption,
          concurrency: global.concurrency,
          query,
          type: options.type,
          regex: options.regex,
          json: options.json,
        })
      }),
    )
}
