/**
 * 対象リポジトリの選択(`docs/glossary.md`「選択」)の判定。描画と保存から切り離した純粋な関数だけを置く。
 *
 * リポジトリは `namespace/name` のパス(`repositoryPath()`)で数える。
 */

/** 保存する選択。`known` は利用者が確認済みのリポジトリで、それ以外の現存するものが「新規」になる。 */
export interface RepositorySelection {
  selected: readonly string[]
  known: readonly string[]
}

/** 接続(種別とホスト)と Namespace の組ごとの保存先のキー。トークンは含めない。 */
export function selectionStorageKey(
  kind: string,
  host: string,
  namespacePath: string,
): string {
  return `gbm:selection:${kind}:${host}:${namespacePath}`
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
}

/** 保存値を読む。壊れている・古い形のときは `undefined`(呼ぶ側が全選択へ戻す)。 */
export function parseStoredSelection(
  raw: string,
): RepositorySelection | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return undefined
  }
  if (typeof parsed !== "object" || parsed === null) return undefined

  const { selected, known } = parsed as Record<string, unknown>
  if (!isStringArray(selected) || !isStringArray(known)) return undefined
  return { selected, known }
}

/**
 * 保存された選択を、いま Namespace にあるリポジトリへ合わせる。
 *
 * - 記憶が無い(`undefined`)なら全選択で、すべて確認済み
 * - 無くなったリポジトリは選択からも確認済みからも外す
 * - 確認済みでない現存のリポジトリは「新規」で、選択しない
 */
export function resolveSelection(
  stored: RepositorySelection | undefined,
  current: readonly string[],
): RepositorySelection {
  if (stored === undefined)
    return { selected: [...current], known: [...current] }

  const selected = new Set(stored.selected)
  const known = new Set(stored.known)
  return {
    selected: current.filter((path) => selected.has(path) && known.has(path)),
    known: current.filter((path) => known.has(path)),
  }
}

/** 確認済みでない現存のリポジトリ(「新規」の表示対象)。 */
export function newRepositories(
  selection: RepositorySelection,
  current: readonly string[],
): string[] {
  const known = new Set(selection.known)
  return current.filter((path) => !known.has(path))
}

/** パネルを閉じた時点で、現存のリポジトリをすべて確認済みにする。 */
export function markAllKnown(
  selection: RepositorySelection,
  current: readonly string[],
): RepositorySelection {
  return { selected: selection.selected, known: [...current] }
}

export function toggleRepository(
  selection: RepositorySelection,
  path: string,
): RepositorySelection {
  const selected = selection.selected.includes(path)
    ? selection.selected.filter((item) => item !== path)
    : [...selection.selected, path]
  return { ...selection, selected }
}

/** `paths` をすべて選択する(絞り込み中は見えているものだけを渡す)。 */
export function selectRepositories(
  selection: RepositorySelection,
  paths: readonly string[],
): RepositorySelection {
  const selected = new Set([...selection.selected, ...paths])
  return { ...selection, selected: [...selected] }
}

/** `paths` をすべて解除する。 */
export function deselectRepositories(
  selection: RepositorySelection,
  paths: readonly string[],
): RepositorySelection {
  const removed = new Set(paths)
  return {
    ...selection,
    selected: selection.selected.filter((path) => !removed.has(path)),
  }
}

/** パスに `query`(前後の空白を除き、大文字小文字を区別しない)を含むものだけを残す。 */
export function filterByName(
  paths: readonly string[],
  query: string,
): string[] {
  const needle = query.trim().toLowerCase()
  if (needle === "") return [...paths]
  return paths.filter((path) => path.toLowerCase().includes(needle))
}

/** プレビューを作った時点の選択と、いまの選択の差。 */
export interface SelectionDiff {
  added: string[]
  removed: string[]
}

export function diffSelection(
  before: readonly string[],
  after: readonly string[],
): SelectionDiff {
  const beforeSet = new Set(before)
  const afterSet = new Set(after)
  return {
    added: after.filter((path) => !beforeSet.has(path)),
    removed: before.filter((path) => !afterSet.has(path)),
  }
}

/** プレビューの作成後に選択が変わったか(変わっていれば、作り直すまで実行できない)。 */
export function isPreviewStale(diff: SelectionDiff): boolean {
  return diff.added.length > 0 || diff.removed.length > 0
}

const LISTED_NAMES = 3

function describeChanged(label: string, paths: readonly string[]): string {
  const names = paths.map((path) => path.slice(path.lastIndexOf("/") + 1))
  const listed = names.slice(0, LISTED_NAMES).join("・")
  const rest = names.length - LISTED_NAMES
  return `${label} ${names.length} 件: ${listed}${rest > 0 ? ` ほか ${rest} 件` : ""}`
}

/** 選択の変更の内容。「追加 1 件: search-indexer」のように、足した件数と名前、外した件数と名前。 */
export function describeSelectionChange(diff: SelectionDiff): string {
  const parts: string[] = []
  if (diff.added.length > 0) parts.push(describeChanged("追加", diff.added))
  if (diff.removed.length > 0) parts.push(describeChanged("除外", diff.removed))
  return parts.join("、")
}
