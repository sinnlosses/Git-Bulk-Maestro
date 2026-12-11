import { describe, expect, it, vi } from "vitest"
import {
  computeDefaultBranchPreviewRow,
  describeDefaultBranchPrecheck,
  isDefaultBranchTarget,
} from "./defaultBranch"
import type { Branch, RepositoryRef } from "./types"

const repository: RepositoryRef = { namespace: "acme", name: "widgets" }

function adapterWith(branches: readonly string[]) {
  const findBranch = vi.fn(
    async (_: RepositoryRef, name: string): Promise<Branch | undefined> =>
      branches.includes(name)
        ? { name, commitSha: `sha-${name}`, webUrl: undefined }
        : undefined,
  )
  return { findBranch }
}

describe("computeDefaultBranchPreviewRow", () => {
  it("新しいブランチがあれば問題なし。ブランチを1回だけ引く", async () => {
    const adapter = adapterWith(["master", "main"])
    const row = await computeDefaultBranchPreviewRow(
      adapter,
      repository,
      "master",
      "main",
    )
    expect(row).toEqual({
      repository,
      current: "master",
      branch: "main",
      precheck: { status: "clear" },
    })
    expect(adapter.findBranch).toHaveBeenCalledTimes(1)
  })

  it("既にデフォルトブランチなら、ブランチを引かない", async () => {
    const adapter = adapterWith(["main"])
    const row = await computeDefaultBranchPreviewRow(
      adapter,
      repository,
      "main",
      "main",
    )
    expect(row.precheck).toEqual({ status: "already-default", branch: "main" })
    expect(adapter.findBranch).not.toHaveBeenCalled()
  })

  it("ブランチが無ければ missing-branch。ブランチを1回だけ引く", async () => {
    const adapter = adapterWith(["master"])
    const row = await computeDefaultBranchPreviewRow(
      adapter,
      repository,
      "master",
      "develop",
    )
    expect(row.precheck).toEqual({
      status: "missing-branch",
      branch: "develop",
    })
    expect(adapter.findBranch).toHaveBeenCalledTimes(1)
  })
})

describe("isDefaultBranchTarget / describeDefaultBranchPrecheck", () => {
  it("clear だけが対象になる", () => {
    expect(isDefaultBranchTarget({ status: "clear" })).toBe(true)
    expect(
      isDefaultBranchTarget({ status: "already-default", branch: "main" }),
    ).toBe(false)
    expect(
      isDefaultBranchTarget({ status: "missing-branch", branch: "main" }),
    ).toBe(false)
  })

  it("状態ごとの表示語", () => {
    expect(describeDefaultBranchPrecheck({ status: "clear" })).toBe("問題なし")
    expect(
      describeDefaultBranchPrecheck({
        status: "already-default",
        branch: "main",
      }),
    ).toBe("既にデフォルトブランチです: main")
    expect(
      describeDefaultBranchPrecheck({
        status: "missing-branch",
        branch: "main",
      }),
    ).toBe("ブランチがありません: main")
  })
})
