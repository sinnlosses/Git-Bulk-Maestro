import { describe, expect, it } from "vitest"
import type { BulkOutcome } from "../utils/bulk"
import type { DiffRow } from "./diff"
import { buildDiffCsv, buildDiffMarkdown, shortSha } from "./diffReport"
import type { CommitSummary, RepositoryRef } from "./types"

function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

function commit(sha: string, title: string, author = "alice"): CommitSummary {
  return {
    sha,
    title,
    author,
    committedAt: "2026-01-02T03:04:05Z",
    webUrl: undefined,
  }
}

const SHA_A = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"
const SHA_B = "b1b2c3d4e5f60718293a4b5c6d7e8f9012345678"
const SHA_C = "c1b2c3d4e5f60718293a4b5c6d7e8f9012345678"

const changed: BulkOutcome<DiffRow> = {
  status: "fulfilled",
  repository: repo("billing"),
  value: {
    status: "changed",
    repository: repo("billing"),
    base: "v1.0.0",
    head: "main",
    comparison: {
      total: 5,
      commits: [
        commit(SHA_A, "Add export"),
        commit(SHA_B, 'Fix "quote", comma'),
      ],
      webUrl: "https://example.com/compare/v1.0.0...main",
    },
  },
}

const second: BulkOutcome<DiffRow> = {
  status: "fulfilled",
  repository: repo("auth"),
  value: {
    status: "changed",
    repository: repo("auth"),
    base: "v2.0.0",
    head: "main",
    comparison: {
      total: 1,
      commits: [commit(SHA_C, "Line1\nLine2", "bob")],
      webUrl: undefined,
    },
  },
}

const unchanged: BulkOutcome<DiffRow> = {
  status: "fulfilled",
  repository: repo("quiet"),
  value: {
    status: "unchanged",
    repository: repo("quiet"),
    base: "v1.0.0",
    head: "main",
    comparison: { total: 0, commits: [], webUrl: undefined },
  },
}

const unavailable: BulkOutcome<DiffRow> = {
  status: "fulfilled",
  repository: repo("fresh"),
  value: {
    status: "unavailable",
    repository: repo("fresh"),
    base: undefined,
    head: "main",
    reason: "タグがありません",
  },
}

const rejected: BulkOutcome<DiffRow> = {
  status: "rejected",
  repository: repo("locked"),
  reason: "権限がありません",
}

const OUTCOMES = [changed, unchanged, unavailable, rejected, second]
const OPTIONS = {
  base: { kind: "latest-tag" },
  head: { kind: "default" },
} as const

// 入力のコミットが出力に全部残ることの検査。`names` はその出力が載せるはずのリポジトリ名、
// `shas` は出力での SHA の表記。
function assertKeepsAll(
  output: string,
  names: readonly string[],
  shas: readonly string[],
): void {
  for (const text of [...names, ...shas]) {
    if (!output.includes(text)) throw new Error(`出力から欠けた: ${text}`)
  }
}

const ALL_SHAS = [SHA_A, SHA_B, SHA_C]

describe("buildDiffMarkdown", () => {
  const markdown = buildDiffMarkdown(OUTCOMES, OPTIONS)

  it("入力のリポジトリと全コミットが残る", () => {
    assertKeepsAll(
      markdown,
      OUTCOMES.map((outcome) => `${outcome.repository.name}`),
      ALL_SHAS.map(shortSha),
    )
  })

  it("検査は、SHA が1つ欠けた出力で落ちる", () => {
    const lacking = markdown.replace(shortSha(SHA_B), "")
    expect(() => assertKeepsAll(lacking, [], ALL_SHAS.map(shortSha))).toThrow(
      `出力から欠けた: ${shortSha(SHA_B)}`,
    )
  })

  it("差分ありのリポジトリごとに見出しを置き、超えた分は「ほか N 件」にする", () => {
    expect(markdown).toContain("## acme/billing")
    expect(markdown).toContain("5 件")
    expect(markdown).toContain("- ほか 3 件")
    expect(markdown.match(/- ほか/g)).toHaveLength(1)
  })

  it("差分なしと比較できないリポジトリは末尾にまとめ、取得失敗は別の節に載せる", () => {
    const tail = markdown.slice(markdown.indexOf("## 差分なし"))
    expect(tail).toContain("- acme/quiet: 差分なし")
    expect(tail).toContain("- acme/fresh: 比較できない(タグがありません)")
    expect(tail).toContain("## 取得できなかったリポジトリ")
    expect(tail).toContain("- acme/locked: 権限がありません")
    expect(markdown.indexOf("## acme/auth")).toBeLessThan(
      markdown.indexOf("## 差分なし"),
    )
  })
})

describe("buildDiffCsv", () => {
  const csv = buildDiffCsv(OUTCOMES)

  it("差分ありのリポジトリ名と全 SHA が残る", () => {
    assertKeepsAll(csv, ["acme/billing", "acme/auth"], ALL_SHAS)
  })

  it("検査は、SHA が1つ欠けた出力で落ちる", () => {
    expect(() => assertKeepsAll(csv.replace(SHA_A, ""), [], ALL_SHAS)).toThrow(
      `出力から欠けた: ${SHA_A}`,
    )
  })

  it("ヘッダ行があり、差分なし・比較できない・取得失敗の行は載せない", () => {
    expect(csv.startsWith("リポジトリ,比較元,比較先,SHA,作者,日時,1行目")).toBe(
      true,
    )
    expect(csv).not.toContain("quiet")
    expect(csv).not.toContain("fresh")
    expect(csv).not.toContain("locked")
  })

  it("値の中のコンマ・二重引用符・改行を二重引用符で囲み、二重引用符は重ねる", () => {
    expect(csv).toContain('"Fix ""quote"", comma"')
    expect(csv).toContain('"Line1\nLine2"')
    expect(csv).toContain(`acme/billing,v1.0.0,main,${SHA_A},alice,`)
  })
})
