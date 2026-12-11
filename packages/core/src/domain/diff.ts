import type { PlatformAdapter } from "../platform/adapter"
import { latestReleaseTag, previousReleaseTag } from "./pattern"
import type { Comparison, RepositoryRef, Tag } from "./types"

/**
 * 差分レポートの比較元・比較先の指定(`docs/glossary.md`「ref」)。リポジトリごとの実際の名前には
 * `resolveRef()` で解決する。
 */
export type RefSpec =
  | { kind: "default" }
  | { kind: "latest-tag" }
  | { kind: "previous-tag" }
  | { kind: "name"; name: string }

export type RefSpecParseResult =
  | { status: "valid"; spec: RefSpec }
  | { status: "invalid"; message: string }

const KEYWORD_SPECS: Readonly<Record<string, RefSpec>> = {
  "@default": { kind: "default" },
  "@latest-tag": { kind: "latest-tag" },
  "@previous-tag": { kind: "previous-tag" },
}

/**
 * 入力の文字列を `RefSpec` に解釈する。`@` で始まる指定は3種類だけで、それ以外と
 * 空文字は入力の誤り。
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
  if (trimmed.startsWith("@")) {
    return {
      status: "invalid",
      message: `ref の指定が不正です: ${trimmed}(@default・@latest-tag・@previous-tag のいずれか、または ref の名前)`,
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
      return "@latest-tag"
    case "previous-tag":
      return "@previous-tag"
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
  /** 名前の指定と同名のブランチがあるか。名前の指定のときだけ見る。 */
  branchExists: boolean
}

function noReleaseTagReason(tags: readonly Tag[]): string {
  return tags.length === 0
    ? "タグがありません"
    : "プレリリースでない semver のタグがありません"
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
      const latest = latestReleaseTag(context.tags)
      return latest === undefined
        ? { status: "unresolvable", reason: noReleaseTagReason(context.tags) }
        : { status: "resolved", name: latest.name }
    }
    case "previous-tag": {
      if (latestReleaseTag(context.tags) === undefined) {
        return {
          status: "unresolvable",
          reason: noReleaseTagReason(context.tags),
        }
      }
      const previous = previousReleaseTag(context.tags)
      if (previous !== undefined) {
        return { status: "resolved", name: previous.name }
      }
      return {
        status: "unresolvable",
        reason:
          context.tags.length === 1
            ? "タグが1つしかありません"
            : "プレリリースでない semver のタグが1つしかありません",
      }
    }
    case "name":
      return context.branchExists ||
        context.tags.some((tag) => tag.name === spec.name)
        ? { status: "resolved", name: spec.name }
        : { status: "unresolvable", reason: `ref がありません: ${spec.name}` }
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
 * 1リポジトリぶんの差分の行を組み立てる。タグは、タグ基準の指定があるとき、または名前の指定が
 * ブランチに無いときだけ1回引く。ref が解決できなければ比較せず `unavailable` で返す。
 * 通信や権限の失敗は例外のまま投げる(`runBulk()` の `rejected` になる)。
 */
export async function computeDiffRow(
  adapter: Pick<PlatformAdapter, "listTags" | "findBranch" | "compareRefs">,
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

  async function resolve(spec: RefSpec): Promise<RefResolution> {
    const branchExists =
      spec.kind === "name"
        ? (await adapter.findBranch(repository, spec.name)) !== undefined
        : false
    const needsTags =
      spec.kind === "latest-tag" ||
      spec.kind === "previous-tag" ||
      (spec.kind === "name" && !branchExists)
    const tags = needsTags ? await loadTags() : []
    return resolveRef(spec, { defaultBranch, tags, branchExists })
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
