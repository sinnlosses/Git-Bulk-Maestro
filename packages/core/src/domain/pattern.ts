import type { RepositoryRef, Tag } from "./types"

/** `{date}` の書式。既定は `YYYY-MM-DD`。 */
export type DateFormat = "YYYY-MM-DD" | "YYYYMMDD" | "YY.MM.DD"

/** `{datetime}` の書式。既定は `YYYY-MM-DD-HHmm`。 */
export type DateTimeFormat = "YYYY-MM-DD-HHmm" | "YYYYMMDD-HHmm"

/** パターン解決で使う `{date}` / `{datetime}` の書式指定。省略時は既定の書式を使う。 */
export interface PatternFormats {
  date?: DateFormat
  datetime?: DateTimeFormat
}

/**
 * パターン文字列(タグ名の雛形)の解決結果。
 *
 * 採番できない・プレースホルダが不正といった理由で解決できないことがあるため、例外ではなく
 * 判別可能なユニオンで返す。呼び出し側(一覧の「状態」列)は `reason` をそのまま表示できる。
 */
export type PatternResolution =
  | { status: "resolved"; value: string }
  | { status: "unresolved"; reason: string }

interface Semver {
  major: number
  minor: number
  patch: number
}

type NextField = "major" | "minor" | "patch"

// `v` 接頭辞は任意、プレリリース(`-rc.1` など)とビルドメタデータ(`+build`)は
// 構文としては受け取るが、プレリリースの有無は呼び出し元で候補から除外するために使う。
const SEMVER_PATTERN =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

function parseSemver(
  tagName: string,
): { version: Semver; isPrerelease: boolean } | undefined {
  const match = SEMVER_PATTERN.exec(tagName)
  if (match === null) return undefined

  const majorText = match[1]
  const minorText = match[2]
  const patchText = match[3]
  if (
    majorText === undefined ||
    minorText === undefined ||
    patchText === undefined
  ) {
    return undefined
  }

  return {
    version: {
      major: Number(majorText),
      minor: Number(minorText),
      patch: Number(patchText),
    },
    isPrerelease: match[4] !== undefined,
  }
}

// 数値として比較する。`v1.10.0` と `v1.2.3` を文字列比較すると `"1.10.0" < "1.2.3"` になって
// 壊れるため、必ず major → minor → patch の順に数値で比較する。
function compareSemver(a: Semver, b: Semver): number {
  if (a.major !== b.major) return a.major - b.major
  if (a.minor !== b.minor) return a.minor - b.minor
  return a.patch - b.patch
}

/**
 * semver として解釈できる(かつプレリリースでない)タグのうち最大のものを返す。
 *
 * 採番の基準であると同時に、一覧の「最新タグ」列と「差分がない」の判定基準にもなる。
 * プラットフォームが返すタグの並び順は揃っていないため、順序に頼らずこの規則で選ぶ。
 * 該当するタグが1つも無ければ `undefined`(呼び出し元が「自動採番できません」に変換する)。
 */
export function latestReleaseTag(tags: readonly Tag[]): Tag | undefined {
  return releaseTagsDescending(tags)[0]
}

/**
 * `latestReleaseTag()` と同じ基準で2番目に大きいタグ。対象のタグが1つ以下なら `undefined`。
 * 「前回のリリース」を指す `@previous-tag` の解決に使う。
 */
export function previousReleaseTag(tags: readonly Tag[]): Tag | undefined {
  return releaseTagsDescending(tags)[1]
}

// semver として解釈でき、プレリリースでないタグを、大きい順に並べる。同じ版は入力の順を保つ。
function releaseTagsDescending(tags: readonly Tag[]): Tag[] {
  const releases: { tag: Tag; version: Semver }[] = []
  for (const tag of tags) {
    const parsed = parseSemver(tag.name)
    if (parsed === undefined || parsed.isPrerelease) continue
    releases.push({ tag, version: parsed.version })
  }
  releases.sort((a, b) => compareSemver(b.version, a.version))
  return releases.map((release) => release.tag)
}

function latestReleaseVersion(tags: readonly Tag[]): Semver | undefined {
  const tag = latestReleaseTag(tags)
  if (tag === undefined) return undefined
  return parseSemver(tag.name)?.version
}

// major を上げたら minor と patch は 0、minor を上げたら patch は 0 になる
// (`docs/requirements.md`「採番」)。`{next-major}` などのプレースホルダ1つが
// `major.minor.patch` の完全な形を返す(例: `v{next-patch}` は `v1.10.1` のように
// 展開する。パターン側で `.` を挟んで3つのプレースホルダに分けて書く必要は無い)。
function bump(version: Semver, field: NextField): Semver {
  switch (field) {
    case "major":
      return { major: version.major + 1, minor: 0, patch: 0 }
    case "minor":
      return { major: version.major, minor: version.minor + 1, patch: 0 }
    case "patch":
      return {
        major: version.major,
        minor: version.minor,
        patch: version.patch + 1,
      }
  }
}

function formatVersion(version: Semver): string {
  return `${version.major}.${version.minor}.${version.patch}`
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0")
}

// 端末のローカルタイムゾーンで解決する(`toISOString()` は UTC になるため使わない)。
function formatDate(now: Date, format: DateFormat): string {
  const year = now.getFullYear()
  const month = pad2(now.getMonth() + 1)
  const day = pad2(now.getDate())
  switch (format) {
    case "YYYY-MM-DD":
      return `${year}-${month}-${day}`
    case "YYYYMMDD":
      return `${year}${month}${day}`
    case "YY.MM.DD":
      return `${pad2(year % 100)}.${month}.${day}`
  }
}

function formatDateTime(now: Date, format: DateTimeFormat): string {
  const time = `${pad2(now.getHours())}${pad2(now.getMinutes())}`
  switch (format) {
    case "YYYY-MM-DD-HHmm":
      return `${formatDate(now, "YYYY-MM-DD")}-${time}`
    case "YYYYMMDD-HHmm":
      return `${formatDate(now, "YYYYMMDD")}-${time}`
  }
}

/**
 * タグ作成のパターンで使えるプレースホルダ名の一覧。挿入ボタンなど、選べるものを列挙する
 * UI がそのまま並び順として使える。
 */
export const KNOWN_PLACEHOLDER_NAMES: readonly string[] = [
  "next-major",
  "next-minor",
  "next-patch",
  "date",
  "datetime",
  "repo",
  "namespace",
]

const KNOWN_PLACEHOLDERS: ReadonlySet<string> = new Set(KNOWN_PLACEHOLDER_NAMES)

const NEXT_PLACEHOLDER_NAMES: ReadonlySet<string> = new Set([
  "next-major",
  "next-minor",
  "next-patch",
])

/**
 * パターン文字列を分解した1つの単位。literal はそのまま出力に使う地の文、placeholder は
 * `{...}` の中身。`known` は `KNOWN_PLACEHOLDER_NAMES` に含まれるかどうかで、呼び出し側が
 * 一覧と突き合わせて判定し直す必要が無いようここで確定させて返す。
 */
export type PatternToken =
  | { kind: "literal"; text: string }
  | { kind: "placeholder"; name: string; known: boolean }

/**
 * `parsePattern()` の結果。`{` が閉じないまま終端に達した場合だけ `ok: false` になる
 * (未知のプレースホルダはエラーにせず、トークンの `known: false` で表す)。
 */
export type PatternParseResult =
  | { ok: true; tokens: readonly PatternToken[] }
  | { ok: false; reason: string }

/**
 * パターン文字列を literal / placeholder のトークン列に分解する。タグ作成画面のパターン欄の
 * 下に出す分解表示と、挿入できるプレースホルダの一覧(`KNOWN_PLACEHOLDER_NAMES`)の両方が
 * これを使う。`resolvePattern()` も内部でこれを使い、分解のルールを2箇所に持たない。
 */
export function parsePattern(pattern: string): PatternParseResult {
  const tokens: PatternToken[] = []
  let literal = ""
  let index = 0

  while (index < pattern.length) {
    const char = pattern[index]
    if (char === "{") {
      const closeIndex = pattern.indexOf("}", index + 1)
      if (closeIndex === -1) {
        return {
          ok: false,
          reason: `パターンの "{" が閉じていません(${index}文字目)`,
        }
      }
      if (literal.length > 0) {
        tokens.push({ kind: "literal", text: literal })
        literal = ""
      }
      const name = pattern.slice(index + 1, closeIndex)
      tokens.push({
        kind: "placeholder",
        name,
        known: KNOWN_PLACEHOLDERS.has(name),
      })
      index = closeIndex + 1
    } else {
      literal += char
      index += 1
    }
  }

  if (literal.length > 0) {
    tokens.push({ kind: "literal", text: literal })
  }

  return { ok: true, tokens }
}

// latest は next-* を含むパターンでだけ計算される。到達すればコードの不備なので、
// undefined のまま使う(`as` や `!` で握りつぶす)のではなく、ここで例外にする。
function requireVersion(version: Semver | undefined): Semver {
  if (version === undefined) {
    throw new Error(
      "プレースホルダの解決に必要なバージョンが計算されていません",
    )
  }
  return version
}

/**
 * パターン文字列を、指定したリポジトリ・既存タグ・現在時刻に基づいて実際のタグ名に解決する。
 *
 * 現在時刻を関数の内部で取得せず引数で受け取るのは、一覧にプレビューを出した時点の日時を
 * 実行まで固定して使うため(`docs/requirements.md`「タグ作成 / 日時」)。同じ `now` を渡せば
 * 常に同じ結果になる。
 */
export function resolvePattern(
  pattern: string,
  repository: RepositoryRef,
  existingTags: readonly Tag[],
  now: Date,
  formats: PatternFormats = {},
): PatternResolution {
  const parsed = parsePattern(pattern)
  if (!parsed.ok) {
    return { status: "unresolved", reason: parsed.reason }
  }

  for (const token of parsed.tokens) {
    if (token.kind === "placeholder" && !token.known) {
      return {
        status: "unresolved",
        reason: `不明なプレースホルダです: {${token.name}}`,
      }
    }
  }

  const usesNextPlaceholder = parsed.tokens.some(
    (token) =>
      token.kind === "placeholder" && NEXT_PLACEHOLDER_NAMES.has(token.name),
  )
  let latest: Semver | undefined
  if (usesNextPlaceholder) {
    latest = latestReleaseVersion(existingTags)
    if (latest === undefined) {
      return { status: "unresolved", reason: "自動採番できません" }
    }
  }

  const dateText = formatDate(now, formats.date ?? "YYYY-MM-DD")
  const datetimeText = formatDateTime(
    now,
    formats.datetime ?? "YYYY-MM-DD-HHmm",
  )

  const value = parsed.tokens
    .map((token) => {
      if (token.kind === "literal") return token.text
      switch (token.name) {
        case "next-major":
          return formatVersion(bump(requireVersion(latest), "major"))
        case "next-minor":
          return formatVersion(bump(requireVersion(latest), "minor"))
        case "next-patch":
          return formatVersion(bump(requireVersion(latest), "patch"))
        case "date":
          return dateText
        case "datetime":
          return datetimeText
        case "repo":
          return repository.name
        case "namespace":
          return repository.namespace
        default:
          // KNOWN_PLACEHOLDERS のチェックを上で通しているため到達しない。
          throw new Error(`未対応のプレースホルダです: {${token.name}}`)
      }
    })
    .join("")

  return { status: "resolved", value }
}
