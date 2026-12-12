import { z } from "zod"
import type { PlatformAdapter } from "../platform/adapter"
import type { RepositoryRef } from "./types"

/** 検索する ref の種別。`all` はブランチとタグの両方。 */
const refSearchTypeSchema = z.enum(["branch", "tag", "all"])
export type RefSearchType = z.infer<typeof refSearchTypeSchema>

/** 照合方法。`partial` は大文字と小文字を区別しない部分一致、`regex` は JavaScript の正規表現。 */
export type RefSearchMode = "partial" | "regex"

export type RefSearchTypeParseResult =
  | { status: "valid"; type: RefSearchType }
  | { status: "invalid"; message: string }

/** 入力の文字列を `RefSearchType` に解釈する。 */
export function parseRefSearchType(text: string): RefSearchTypeParseResult {
  const parsed = refSearchTypeSchema.safeParse(text)
  if (parsed.success) return { status: "valid", type: parsed.data }
  return {
    status: "invalid",
    message: `種別が不正です: ${text}(${refSearchTypeSchema.options.join("・")} のいずれか)`,
  }
}

export type RefMatcherResult =
  | { status: "valid"; matches: (name: string) => boolean }
  | { status: "invalid"; message: string }

/**
 * 検索語と照合方法から、ref の名前の照合器を作る。空の検索語と不正な正規表現は例外にせず
 * `invalid` で返す(リクエストを送る前に入力の誤りとして示すため)。
 * 正規表現は名前の一部に一致すれば当たりで、フラグは付けない。
 */
export function createRefMatcher(
  text: string,
  mode: RefSearchMode,
): RefMatcherResult {
  if (text.trim() === "") {
    return { status: "invalid", message: "検索語を入力してください" }
  }
  switch (mode) {
    case "partial": {
      const needle = text.toLowerCase()
      return {
        status: "valid",
        matches: (name) => name.toLowerCase().includes(needle),
      }
    }
    case "regex": {
      try {
        const pattern = new RegExp(text)
        return { status: "valid", matches: (name) => pattern.test(name) }
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        return {
          status: "invalid",
          message: `正規表現が不正です: ${detail}`,
        }
      }
    }
  }
}

/** 一致した ref 1件。 */
export interface RefMatch {
  kind: "branch" | "tag"
  name: string
  commitSha: string
  /** プラットフォーム上の ref のページ。 */
  webUrl: string | undefined
}

/** ref 検索の1行(1リポジトリぶん)。一致が無いことも結果として持つ。 */
export interface RefSearchRow {
  status: "matched" | "unmatched"
  repository: RepositoryRef
  matches: RefMatch[]
  /** 取得の上限に達した種別があり、結果が一部であるとき真。 */
  truncated: boolean
}

/**
 * 1リポジトリぶんの検索の行を組み立てる。指定した種別の一覧だけを取得する。通信や権限の失敗は
 * 例外のまま投げる(`runBulk()` の `rejected` になる)。
 */
export async function computeRefSearchRow(
  adapter: Pick<PlatformAdapter, "listBranches" | "listAllTags">,
  repository: RepositoryRef,
  type: RefSearchType,
  matcher: (name: string) => boolean,
): Promise<RefSearchRow> {
  const [branches, tags] = await Promise.all([
    type === "tag" ? undefined : adapter.listBranches(repository),
    type === "branch" ? undefined : adapter.listAllTags(repository),
  ])

  const matches: RefMatch[] = []
  for (const [kind, list] of [
    ["branch", branches],
    ["tag", tags],
  ] as const) {
    for (const ref of list?.refs ?? []) {
      if (matcher(ref.name)) {
        matches.push({
          kind,
          name: ref.name,
          commitSha: ref.commitSha,
          webUrl: ref.webUrl,
        })
      }
    }
  }

  return {
    status: matches.length > 0 ? "matched" : "unmatched",
    repository,
    matches,
    truncated: branches?.truncated === true || tags?.truncated === true,
  }
}

/** 状態の短い語。CLI と Web が同じ語を出すために `core` に置く。 */
export function describeRefSearchStatus(row: RefSearchRow): string {
  switch (row.status) {
    case "matched":
      return "一致あり"
    case "unmatched":
      return "一致なし"
  }
}

/** 「一致ありだけを表示」の判定。 */
export function isRefSearchMatched(row: RefSearchRow): boolean {
  return row.status === "matched"
}
