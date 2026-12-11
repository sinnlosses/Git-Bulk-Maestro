import type { BulkOutcome } from "../utils/bulk"
import type { DiffRow, RefSpec } from "./diff"
import { describeDiffStatus, describeRefSpec } from "./diff"
import { repositoryPath } from "./types"

export interface DiffMarkdownOptions {
  /** 入力された指定(解決前)。見出しの下に示す。 */
  base: RefSpec
  head: RefSpec
}

const SHORT_SHA_LENGTH = 7

/** 表示用の短い SHA。 */
export function shortSha(sha: string): string {
  return sha.slice(0, SHORT_SHA_LENGTH)
}

function range(row: Extract<DiffRow, { status: "changed" | "unchanged" }>) {
  return `\`${row.base}\` → \`${row.head}\``
}

/**
 * Markdown のレポートを組み立てる。差分ありのリポジトリごとに見出しとコミットの箇条書きを置き、
 * 差分なしと比較できないリポジトリ、取得できなかったリポジトリは末尾にまとめる。
 */
export function buildDiffMarkdown(
  outcomes: readonly BulkOutcome<DiffRow>[],
  options: DiffMarkdownOptions,
): string {
  const lines: string[] = [
    "# 差分レポート",
    "",
    `比較: \`${describeRefSpec(options.base)}\` → \`${describeRefSpec(options.head)}\``,
  ]

  const rest: string[] = []
  const failed: string[] = []
  for (const outcome of outcomes) {
    const name = repositoryPath(outcome.repository)
    if (outcome.status === "rejected") {
      failed.push(`- ${name}: ${outcome.reason}`)
      continue
    }
    const row = outcome.value
    if (row.status !== "changed") {
      rest.push(`- ${name}: ${describeDiffStatus(row)}`)
      continue
    }

    const { comparison } = row
    lines.push("", `## ${name}`, "")
    const link =
      comparison.webUrl === undefined ? "" : ` ([比較](${comparison.webUrl}))`
    lines.push(`${range(row)}: ${comparison.total} 件${link}`, "")
    for (const commit of comparison.commits) {
      lines.push(
        `- \`${shortSha(commit.sha)}\` ${commit.title} (${commit.author}, ${commit.committedAt})`,
      )
    }
    const omitted = comparison.total - comparison.commits.length
    if (omitted > 0) lines.push(`- ほか ${omitted} 件`)
  }

  if (rest.length > 0) {
    lines.push("", "## 差分なし・比較できないリポジトリ", "", ...rest)
  }
  if (failed.length > 0) {
    lines.push("", "## 取得できなかったリポジトリ", "", ...failed)
  }
  return lines.join("\n")
}

// RFC 4180: コンマ・二重引用符・改行を含む値は二重引用符で囲み、中の `"` は `""` にする。
function csvValue(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

const CSV_HEADER = [
  "リポジトリ",
  "比較元",
  "比較先",
  "SHA",
  "作者",
  "日時",
  "1行目",
]

/** CSV を組み立てる。1コミット1行で、コミットを持たない行と取得できなかった行は載せない。 */
export function buildDiffCsv(
  outcomes: readonly BulkOutcome<DiffRow>[],
): string {
  const records: string[][] = [CSV_HEADER]
  for (const outcome of outcomes) {
    if (outcome.status !== "fulfilled" || outcome.value.status !== "changed") {
      continue
    }
    const row = outcome.value
    for (const commit of row.comparison.commits) {
      records.push([
        repositoryPath(row.repository),
        row.base,
        row.head,
        commit.sha,
        commit.author,
        commit.committedAt,
        commit.title,
      ])
    }
  }
  return records.map((record) => record.map(csvValue).join(",")).join("\r\n")
}
