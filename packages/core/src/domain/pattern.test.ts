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
  const now = new Date(2026, 6, 2)

  it.each([
    {
      // 文字列比較にすると v1.2.3 が基準になる。
      label: "v1.2.3 と v1.10.0 なら v1.10.0 を基準にする",
      pattern: "v{next-patch}",
      tags: ["v1.2.3", "v1.10.0"],
      value: "v1.10.1",
    },
    {
      // v2.0.0-rc.1 を候補に含めると基準が v2.0.0 になり v3.0.0 になる。
      label: "プレリリース(v2.0.0-rc.1)は採番の候補から除外する",
      pattern: "v{next-major}",
      tags: ["v1.5.0", "v2.0.0-rc.1"],
      value: "v2.0.0",
    },
    {
      label: "major を上げると minor と patch が0になる",
      pattern: "v{next-major}",
      tags: ["v1.2.3"],
      value: "v2.0.0",
    },
    {
      label: "minor を上げると patch が0になる",
      pattern: "v{next-minor}",
      tags: ["v1.2.3"],
      value: "v1.3.0",
    },
    {
      label: "v 接頭辞の有無に関わらず semver として解釈する",
      pattern: "{next-patch}",
      tags: ["1.2.3"],
      value: "1.2.4",
    },
    {
      label: "{repo} と {namespace} をリポジトリの値に置換する",
      pattern: "{namespace}-{repo}-release",
      tags: [],
      value: "acme-widget-release",
    },
    {
      label: "{date} の既定書式は YYYY-MM-DD",
      pattern: "backup-{date}",
      tags: [],
      value: "backup-2026-07-02",
    },
  ])("$label", ({ pattern, tags, value }) => {
    expect(resolvePattern(pattern, repo, tags.map(tag), now)).toEqual({
      status: "resolved",
      value,
    })
  })

  it.each([
    {
      label: "{date} の書式に YYYYMMDD を選べる",
      pattern: "{date}",
      formats: { date: "YYYYMMDD" },
      value: "20260702",
    },
    {
      label: "{date} の書式に YY.MM.DD を選べる",
      pattern: "{date}",
      formats: { date: "YY.MM.DD" },
      value: "26.07.02",
    },
    {
      label: "{datetime} の書式に YYYYMMDD-HHmm を選べる",
      pattern: "{datetime}",
      formats: { datetime: "YYYYMMDD-HHmm" },
      value: "20260702-0905",
    },
  ] as const)("$label", ({ pattern, formats, value }) => {
    expect(
      resolvePattern(pattern, repo, [], new Date(2026, 6, 2, 9, 5), formats),
    ).toEqual({ status: "resolved", value })
  })

  it("semver として解釈できるタグが無いときは自動採番できませんと返す", () => {
    const result = resolvePattern(
      "v{next-patch}",
      repo,
      [tag("release-2026-07-02")],
      now,
    )

    expect(result).toEqual({
      status: "unresolved",
      reason: "自動採番できません",
    })
  })

  it("同じ入力で2回解決しても同じ日時になる(注入した現在時刻を使う)", () => {
    const fixed = new Date(2026, 6, 2, 9, 5)

    const first = resolvePattern("release-{datetime}", repo, [], fixed)
    const second = resolvePattern("release-{datetime}", repo, [], fixed)

    expect(first).toEqual(second)
    expect(first).toEqual({
      status: "resolved",
      value: "release-2026-07-02-0905",
    })
  })

  it("未知のプレースホルダはエラー扱いにして黙って通さない", () => {
    const result = resolvePattern("release-{unknown}", repo, [], now)

    expect(result.status).toBe("unresolved")
    expect(result).toMatchObject({
      reason: expect.stringContaining("{unknown}"),
    })
  })

  it("閉じていない { もエラー扱いにする", () => {
    const result = resolvePattern("v{next-patch", repo, [tag("v1.0.0")], now)

    expect(result.status).toBe("unresolved")
  })
})

describe("parsePattern", () => {
  it.each([
    {
      label: "literal のみを1つのトークンにする",
      input: "release",
      expected: {
        ok: true,
        tokens: [{ kind: "literal", text: "release" }],
      },
    },
    {
      label: "placeholder のみを既知のトークンにする",
      input: "{repo}",
      expected: {
        ok: true,
        tokens: [{ kind: "placeholder", name: "repo", known: true }],
      },
    },
    {
      label: "混在するパターンを順番どおりに分解する",
      input: "v{next-patch}-{date}-release",
      expected: {
        ok: true,
        tokens: [
          { kind: "literal", text: "v" },
          { kind: "placeholder", name: "next-patch", known: true },
          { kind: "literal", text: "-" },
          { kind: "placeholder", name: "date", known: true },
          { kind: "literal", text: "-release" },
        ],
      },
    },
    {
      label: "未知のプレースホルダは known: false にする",
      input: "release-{unknown}",
      expected: {
        ok: true,
        tokens: [
          { kind: "literal", text: "release-" },
          { kind: "placeholder", name: "unknown", known: false },
        ],
      },
    },
    {
      label: "{ が閉じていなければ ok: false を返す",
      input: "v{next-patch",
      expected: {
        ok: false,
        reason: 'パターンの "{" が閉じていません(1文字目)',
      },
    },
  ])("$label", ({ input, expected }) => {
    expect(parsePattern(input)).toEqual(expected)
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
