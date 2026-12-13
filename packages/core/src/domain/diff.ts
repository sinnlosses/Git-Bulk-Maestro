import type { PlatformAdapter } from "../platform/adapter"
import { latestReleaseTag } from "./pattern"
import type { Comparison, DatedTag, RepositoryRef, Tag } from "./types"

/**
 * 差分レポートの比較元・比較先の指定(`docs/glossary.md`「ref」)。リポジトリごとの実際の名前には
 * `resolveRef()` で解決する。
 */
export type RefSpec =
  | { kind: "default" }
  | {
      kind: "latest-tag"
      /**
       * 名前に含む文字列(大文字と小文字を区別する)。あれば、それを含むタグのうち指すコミットの
       * 日時が最新のものを選ぶ。無ければ semver として最大のタグ。空の文字列は持たない。
       */
      contains?: string
    }
  | { kind: "name"; name: string }

const LATEST_TAG_PREFIX = "@latest-tag:"

export type RefSpecParseResult =
  | { status: "valid"; spec: RefSpec }
  | { status: "invalid"; message: string }

const KEYWORD_SPECS: Readonly<Record<string, RefSpec>> = {
  "@default": { kind: "default" },
  "@latest-tag": { kind: "latest-tag" },
}

/**
 * 入力の文字列を `RefSpec` に解釈する。`@` で始まる指定は `@default`・`@latest-tag`・
 * `@latest-tag:<文字列>` だけで、それ以外と空文字は入力の誤り。`@latest-tag:` の後ろが空なら
 * `@latest-tag` と同じ。
 */
export function parseRefSpec(text: string): RefSpecParseResult {
  const trimmed = text.trim()
  if (trimmed === "") {
    return { status: "invalid", message: "ref を指定してください" }
  }
  const keyword = Object.hasOwn(KEYWORD_SPECS, trimmed)
    ? KEYWORD_SPECS[trimmed]
    : undefined
  if (keyword !== undefined) return { status: "valid", spec: keyword }
  if (trimmed.startsWith(LATEST_TAG_PREFIX)) {
    const contains = trimmed.slice(LATEST_TAG_PREFIX.length).trim()
    return {
      status: "valid",
      spec:
        contains === ""
          ? { kind: "latest-tag" }
          : { kind: "latest-tag", contains },
    }
  }
  if (trimmed.startsWith("@")) {
    return {
      status: "invalid",
      message: `ref の指定が不正です: ${trimmed}(@default・@latest-tag・@latest-tag:<文字列> のいずれか、またはブランチ名)`,
    }
  }
  return { status: "valid", spec: { kind: "name", name: trimmed } }
}

/** 指定を入力と同じ表記に戻す(`@latest-tag` は解決せず、そのまま)。 */
export function describeRefSpec(spec: RefSpec): string {
  switch (spec.kind) {
    case "default":
      return "@default"
    case "latest-tag":
      return spec.contains === undefined
        ? "@latest-tag"
        : `${LATEST_TAG_PREFIX}${spec.contains}`
    case "name":
      return spec.name
  }
}

export type RefResolution =
  | { status: "resolved"; name: string }
  | { status: "unresolvable"; reason: string }

export interface ResolveRefContext {
  defaultBranch: string
  tags: readonly Tag[]
  /** 名前に文字列を含むタグ。文字列つきの最新タグの指定のときだけ見る。 */
  matchingTags: readonly DatedTag[]
  /** 名前の指定と同名のブランチがあるか。名前の指定のときだけ見る。 */
  branchExists: boolean
}

function noReleaseTagReason(tags: readonly Tag[]): string {
  return tags.length === 0
    ? "タグがありません"
    : "プレリリースでない semver のタグがありません"
}

/**
 * 指すコミットの日時が最新のタグ。同じ日時なら名前の大きいほう。入力の並びには頼らない。
 */
function latestTagByCommitDate(
  tags: readonly DatedTag[],
): DatedTag | undefined {
  let latest: DatedTag | undefined
  for (const tag of tags) {
    if (latest === undefined || isNewer(tag, latest)) latest = tag
  }
  return latest
}

function isNewer(tag: DatedTag, than: DatedTag): boolean {
  const difference = Date.parse(tag.committedAt) - Date.parse(than.committedAt)
  if (difference !== 0) return difference > 0
  return tag.name > than.name
}

/** 指定をリポジトリごとの実際の名前に解決する。解決できない理由の文面はここだけが持つ。 */
export function resolveRef(
  spec: RefSpec,
  context: ResolveRefContext,
): RefResolution {
  switch (spec.kind) {
    case "default":
      return { status: "resolved", name: context.defaultBranch }
    case "latest-tag": {
      if (spec.contains !== undefined) {
        const matched = latestTagByCommitDate(context.matchingTags)
        return matched === undefined
          ? {
              status: "unresolvable",
              reason: `名前に「${spec.contains}」を含むタグがありません`,
            }
          : { status: "resolved", name: matched.name }
      }
      const latest = latestReleaseTag(context.tags)
      return latest === undefined
        ? { status: "unresolvable", reason: noReleaseTagReason(context.tags) }
        : { status: "resolved", name: latest.name }
    }
    case "name":
      return context.branchExists
        ? { status: "resolved", name: spec.name }
        : {
            status: "unresolvable",
            reason: `ブランチがありません: ${spec.name}`,
          }
  }
}

/** 差分レポートの1行。比較できない理由は失敗ではなく結果として持つ。 */
export type DiffRow =
  | {
      status: "changed" | "unchanged"
      repository: RepositoryRef
      /** 解決後の名前。 */
      base: string
      head: string
      comparison: Comparison
    }
  | {
      status: "unavailable"
      repository: RepositoryRef
      /** 解決できた側だけ名前を持つ。 */
      base: string | undefined
      head: string | undefined
      reason: string
    }

/**
 * 1リポジトリぶんの差分の行を組み立てる。タグは、タグ基準の指定があるときだけ1回引く
 * (文字列つきの指定は文字列ごとに1回)。ref が解決できなければ比較せず `unavailable` で返す。
 * 通信や権限の失敗は例外のまま投げる(`runBulk()` の `rejected` になる)。
 */
export async function computeDiffRow(
  adapter: Pick<
    PlatformAdapter,
    "listTags" | "listTagsContaining" | "findBranch" | "compareRefs"
  >,
  repository: RepositoryRef,
  defaultBranch: string,
  base: RefSpec,
  head: RefSpec,
): Promise<DiffRow> {
  let tagsRequest: Promise<Tag[]> | undefined
  const loadTags = (): Promise<Tag[]> => {
    tagsRequest ??= adapter.listTags(repository)
    return tagsRequest
  }
  const matchingRequests = new Map<string, Promise<DatedTag[]>>()
  const loadMatchingTags = (contains: string): Promise<DatedTag[]> => {
    const cached = matchingRequests.get(contains)
    if (cached !== undefined) return cached
    const request = adapter.listTagsContaining(repository, contains)
    matchingRequests.set(contains, request)
    return request
  }

  async function resolve(spec: RefSpec): Promise<RefResolution> {
    const branchExists =
      spec.kind === "name"
        ? (await adapter.findBranch(repository, spec.name)) !== undefined
        : false
    const tags =
      spec.kind === "latest-tag" && spec.contains === undefined
        ? await loadTags()
        : []
    const matchingTags =
      spec.kind === "latest-tag" && spec.contains !== undefined
        ? await loadMatchingTags(spec.contains)
        : []
    return resolveRef(spec, {
      defaultBranch,
      tags,
      matchingTags,
      branchExists,
    })
  }

  const [resolvedBase, resolvedHead] = await Promise.all([
    resolve(base),
    resolve(head),
  ])
  if (resolvedBase.status === "unresolvable") {
    return {
      status: "unavailable",
      repository,
      base: undefined,
      head: resolvedHead.status === "resolved" ? resolvedHead.name : undefined,
      reason: resolvedBase.reason,
    }
  }
  if (resolvedHead.status === "unresolvable") {
    return {
      status: "unavailable",
      repository,
      base: resolvedBase.name,
      head: undefined,
      reason: resolvedHead.reason,
    }
  }

  const comparison = await adapter.compareRefs(
    repository,
    resolvedBase.name,
    resolvedHead.name,
  )
  return {
    status: comparison.total > 0 ? "changed" : "unchanged",
    repository,
    base: resolvedBase.name,
    head: resolvedHead.name,
    comparison,
  }
}

/** 状態の短い語。理由を持つ `unavailable` も、語には理由を含めない。 */
export const DIFF_STATUS_LABEL: Readonly<Record<DiffRow["status"], string>> = {
  changed: "差分あり",
  unchanged: "差分なし",
  unavailable: "比較できない",
}

/** 状態の短い文。CLI と Web が同じ語を出すために `core` に置く。 */
export function describeDiffStatus(row: DiffRow): string {
  const label = DIFF_STATUS_LABEL[row.status]
  return row.status === "unavailable" ? `${label}(${row.reason})` : label
}

/** 「差分ありだけを表示」の判定。 */
export function isDiffChanged(row: DiffRow): boolean {
  return row.status === "changed"
}
