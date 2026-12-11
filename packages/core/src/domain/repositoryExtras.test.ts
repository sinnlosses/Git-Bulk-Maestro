import { describe, expect, it } from "vitest"
import {
  loadAllRepositoryExtras,
  loadRepositoryExtras,
} from "./repositoryExtras"
import type { CiRun, RepositorySummary, Tag } from "./types"

const summary: RepositorySummary = {
  repository: { namespace: "acme", name: "widgets" },
  defaultBranch: "main",
  webUrl: undefined,
  openChangeRequestCount: 0,
}

function tag(name: string): Tag {
  return { name, commitSha: "abc", webUrl: `https://example.com/${name}` }
}

const run: CiRun = { status: "succeeded", webUrl: "https://example.com/run" }

function adapter(options: {
  tags: () => Promise<Tag[]>
  ci: () => Promise<CiRun | undefined>
}) {
  const calls: { ci?: [string, string] } = {}
  return {
    calls,
    value: {
      listTags: options.tags,
      findLatestCiRun: async (
        repository: { namespace: string; name: string },
        ref: string,
      ) => {
        calls.ci = [repository.name, ref]
        return options.ci()
      },
    },
  }
}

describe("loadRepositoryExtras", () => {
  it("両方成功すると最新タグと直近の CI を返し、デフォルトブランチで CI を引く", async () => {
    const { value, calls } = adapter({
      tags: async () => [tag("v1.0.0"), tag("v1.1.0")],
      ci: async () => run,
    })
    expect(await loadRepositoryExtras(value, summary)).toEqual({
      latestTag: { status: "ok", value: tag("v1.1.0") },
      latestCi: { status: "ok", value: run },
    })
    expect(calls.ci).toEqual(["widgets", "main"])
  })

  it("タグが無い、または semver のタグが無いと最新タグは undefined", async () => {
    for (const tags of [[], [tag("nightly")]]) {
      const { value } = adapter({ tags: async () => tags, ci: async () => run })
      expect((await loadRepositoryExtras(value, summary)).latestTag).toEqual({
        status: "ok",
        value: undefined,
      })
    }
  })

  it("CiRun が無いと直近の CI は undefined", async () => {
    const { value } = adapter({
      tags: async () => [tag("v1.0.0")],
      ci: async () => undefined,
    })
    expect((await loadRepositoryExtras(value, summary)).latestCi).toEqual({
      status: "ok",
      value: undefined,
    })
  })

  it("タグ一覧だけ失敗しても直近の CI は ok", async () => {
    const { value } = adapter({
      tags: async () => {
        throw new Error("タグ一覧が失敗")
      },
      ci: async () => run,
    })
    expect(await loadRepositoryExtras(value, summary)).toEqual({
      latestTag: { status: "failed", reason: "タグ一覧が失敗" },
      latestCi: { status: "ok", value: run },
    })
  })

  it("CI だけ失敗しても最新タグは ok", async () => {
    const { value } = adapter({
      tags: async () => [tag("v1.0.0")],
      ci: async () => {
        throw new Error("CI が失敗")
      },
    })
    expect(await loadRepositoryExtras(value, summary)).toEqual({
      latestTag: { status: "ok", value: tag("v1.0.0") },
      latestCi: { status: "failed", reason: "CI が失敗" },
    })
  })

  it("両方失敗すると両方の列が failed", async () => {
    const { value } = adapter({
      tags: async () => {
        throw new Error("a")
      },
      ci: async () => {
        throw "b"
      },
    })
    expect(await loadRepositoryExtras(value, summary)).toEqual({
      latestTag: { status: "failed", reason: "a" },
      latestCi: { status: "failed", reason: "b" },
    })
  })
})

describe("loadAllRepositoryExtras", () => {
  it("全行について取得し、失敗した行も failed の列として onExtras に届く", async () => {
    const rows = ["a", "b", "c"].map(
      (name): RepositorySummary => ({
        ...summary,
        repository: { namespace: "acme", name },
      }),
    )
    const { value } = adapter({
      tags: async () => {
        throw new Error("x")
      },
      ci: async () => run,
    })
    const seen: string[] = []
    await loadAllRepositoryExtras(value, rows, (row, extras) => {
      expect(extras.latestTag.status).toBe("failed")
      seen.push(row.repository.name)
    })
    expect(seen.sort()).toEqual(["a", "b", "c"])
  })
})
