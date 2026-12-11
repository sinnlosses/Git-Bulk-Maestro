import { describe, expect, it } from "vitest"
import {
  latestReleaseTag,
  parsePattern,
  previousReleaseTag,
  resolvePattern,
} from "./pattern"
import type { RepositoryRef, Tag } from "./types"

const repo: RepositoryRef = { namespace: "acme", name: "widget" }

function tag(name: string): Tag {
  return { name, commitSha: "deadbeef", webUrl: undefined }
}

describe("resolvePattern", () => {
  it("v1.2.3 と v1.10.0 が混在するとき v1.10.0 を基準にする(文字列比較にしない)", () => {
    const result = resolvePattern(
      "v{next-patch}",
      repo,
      [tag("v1.2.3"), tag("v1.10.0")],
      new Date(2026, 6, 2),
    )

    expect(result).toEqual({ status: "resolved", value: "v1.10.1" })
  })

  it("プレリリース(v2.0.0-rc.1)は採番の候補から除外する", () => {
    const result = resolvePattern(
      "v{next-major}",
      repo,
      [tag("v1.5.0"), tag("v2.0.0-rc.1")],
      new Date(2026, 6, 2),
    )

    // v2.0.0-rc.1 を候補に含めてしまうと基準が v2.0.0 になり v3.0.0 になる。
    expect(result).toEqual({ status: "resolved", value: "v2.0.0" })
  })

  it("semver として解釈できるタグが無いときは自動採番できませんと返す", () => {
    const result = resolvePattern(
      "v{next-patch}",
      repo,
      [tag("release-2026-07-02")],
      new Date(2026, 6, 2),
    )

    expect(result).toEqual({
      status: "unresolved",
      reason: "自動採番できません",
    })
  })

  it("同じ入力で2回解決しても同じ日時になる(注入した現在時刻を使う)", () => {
    const now = new Date(2026, 6, 2, 9, 5)

    const first = resolvePattern("release-{datetime}", repo, [], now)
    const second = resolvePattern("release-{datetime}", repo, [], now)

    expect(first).toEqual(second)
    expect(first).toEqual({
      status: "resolved",
      value: "release-2026-07-02-0905",
    })
  })

  it("major を上げると minor と patch が0になる", () => {
    const result = resolvePattern(
      "v{next-major}",
      repo,
      [tag("v1.2.3")],
      new Date(2026, 6, 2),
    )

    expect(result).toEqual({ status: "resolved", value: "v2.0.0" })
  })

  it("minor を上げると patch が0になる", () => {
    const result = resolvePattern(
      "v{next-minor}",
      repo,
      [tag("v1.2.3")],
      new Date(2026, 6, 2),
    )

    expect(result).toEqual({ status: "resolved", value: "v1.3.0" })
  })

  it("{repo} と {namespace} をリポジトリの値に置換する", () => {
    const result = resolvePattern(
      "{namespace}-{repo}-release",
      repo,
      [],
      new Date(2026, 6, 2),
    )

    expect(result).toEqual({
      status: "resolved",
      value: "acme-widget-release",
    })
  })

  it("未知のプレースホルダはエラー扱いにして黙って通さない", () => {
    const result = resolvePattern(
      "release-{unknown}",
      repo,
      [],
      new Date(2026, 6, 2),
    )

    expect(result.status).toBe("unresolved")
    expect(result).toMatchObject({
      reason: expect.stringContaining("{unknown}"),
    })
  })

  it("閉じていない { もエラー扱いにする", () => {
    const result = resolvePattern(
      "v{next-patch",
      repo,
      [tag("v1.0.0")],
      new Date(2026, 6, 2),
    )

    expect(result.status).toBe("unresolved")
  })

  it("{date} の既定書式は YYYY-MM-DD", () => {
    const result = resolvePattern(
      "backup-{date}",
      repo,
      [],
      new Date(2026, 6, 2),
    )

    expect(result).toEqual({ status: "resolved", value: "backup-2026-07-02" })
  })

  it("{date} の書式に YYYYMMDD と YY.MM.DD を選べる", () => {
    const now = new Date(2026, 6, 2)

    expect(
      resolvePattern("{date}", repo, [], now, { date: "YYYYMMDD" }),
    ).toEqual({ status: "resolved", value: "20260702" })

    expect(
      resolvePattern("{date}", repo, [], now, { date: "YY.MM.DD" }),
    ).toEqual({ status: "resolved", value: "26.07.02" })
  })

  it("{datetime} の書式に YYYYMMDD-HHmm を選べる", () => {
    const result = resolvePattern(
      "{datetime}",
      repo,
      [],
      new Date(2026, 6, 2, 9, 5),
      {
        datetime: "YYYYMMDD-HHmm",
      },
    )

    expect(result).toEqual({ status: "resolved", value: "20260702-0905" })
  })

  it("v 接頭辞の有無に関わらず semver として解釈する", () => {
    const result = resolvePattern(
      "{next-patch}",
      repo,
      [tag("1.2.3")],
      new Date(2026, 6, 2),
    )

    expect(result).toEqual({ status: "resolved", value: "1.2.4" })
  })
})

describe("parsePattern", () => {
  it("literal のみのパターンを1つのトークンにする", () => {
    const result = parsePattern("release")

    expect(result).toEqual({
      ok: true,
      tokens: [{ kind: "literal", text: "release" }],
    })
  })

  it("placeholder のみのパターンを既知のトークンにする", () => {
    const result = parsePattern("{repo}")

    expect(result).toEqual({
      ok: true,
      tokens: [{ kind: "placeholder", name: "repo", known: true }],
    })
  })

  it("literal と placeholder が混在するパターンを順番どおりに分解する", () => {
    const result = parsePattern("v{next-patch}-{date}-release")

    expect(result).toEqual({
      ok: true,
      tokens: [
        { kind: "literal", text: "v" },
        { kind: "placeholder", name: "next-patch", known: true },
        { kind: "literal", text: "-" },
        { kind: "placeholder", name: "date", known: true },
        { kind: "literal", text: "-release" },
      ],
    })
  })

  it("未知のプレースホルダは known: false のトークンにする(エラーにしない)", () => {
    const result = parsePattern("release-{unknown}")

    expect(result).toEqual({
      ok: true,
      tokens: [
        { kind: "literal", text: "release-" },
        { kind: "placeholder", name: "unknown", known: false },
      ],
    })
  })

  it("{ が閉じていないときは ok: false とその文字目を返す", () => {
    const result = parsePattern("v{next-patch")

    expect(result).toEqual({
      ok: false,
      reason: 'パターンの "{" が閉じていません(1文字目)',
    })
  })
})

describe("previousReleaseTag", () => {
  it("タグが3つあれば、並び順によらず2番目に大きいタグを返す", () => {
    const tags = [tag("v1.2.0"), tag("v1.10.0"), tag("v1.9.0")]
    expect(previousReleaseTag(tags)?.name).toBe("v1.9.0")
    expect(previousReleaseTag([...tags].reverse())?.name).toBe("v1.9.0")
    expect(latestReleaseTag(tags)?.name).toBe("v1.10.0")
  })

  it("タグが2つなら小さいほうを返す", () => {
    expect(previousReleaseTag([tag("v1.0.0"), tag("v2.0.0")])?.name).toBe(
      "v1.0.0",
    )
  })

  it("タグが1つ・0個なら undefined", () => {
    expect(previousReleaseTag([tag("v1.0.0")])).toBeUndefined()
    expect(previousReleaseTag([])).toBeUndefined()
  })

  it("プレリリースと semver でないタグは数えない", () => {
    const tags = [tag("v2.0.0-rc.1"), tag("nightly"), tag("v1.0.0")]
    expect(previousReleaseTag(tags)).toBeUndefined()
    expect(previousReleaseTag([...tags, tag("v0.9.0")])?.name).toBe("v0.9.0")
  })
})
