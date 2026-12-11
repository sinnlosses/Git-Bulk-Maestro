import { describe, expect, it } from "vitest"
import type { PlatformAdapter } from "../platform/adapter"
import {
  computeCiPreviewRow,
  computeCiStatusRow,
  describeCiPrecheck,
  describeCiRunStatus,
  evaluateCiPrecheck,
  isCiTarget,
} from "./ci"
import type { Branch, CiRun } from "./types"

const repository = { namespace: "acme", name: "widgets" }
const branch: Branch = { name: "main", commitSha: "abc", webUrl: undefined }
const run: CiRun = { status: "succeeded", webUrl: "https://example.com/1" }

function adapter(
  overrides: {
    branch?: Branch | undefined
    workflow?: boolean
    latest?: CiRun | undefined
  } = {},
) {
  const calls: string[] = []
  const value: Pick<
    PlatformAdapter,
    "findBranch" | "findWorkflow" | "findLatestCiRun"
  > = {
    findBranch: async () => {
      calls.push("findBranch")
      return "branch" in overrides ? overrides.branch : branch
    },
    findWorkflow: async () => {
      calls.push("findWorkflow")
      return overrides.workflow ?? true
    },
    findLatestCiRun: async () => {
      calls.push("findLatestCiRun")
      return "latest" in overrides ? overrides.latest : run
    },
  }
  return { value, calls }
}

describe("evaluateCiPrecheck", () => {
  it("ブランチが無ければワークフローより先にそれを返す", () => {
    expect(
      evaluateCiPrecheck({
        branch: "x",
        branchExists: false,
        workflow: "ci.yml",
        workflowExists: false,
      }),
    ).toEqual({ status: "missing-branch", branch: "x" })
  })

  it("ワークフローが無ければ対象外", () => {
    const precheck = evaluateCiPrecheck({
      branch: "main",
      branchExists: true,
      workflow: "ci.yml",
      workflowExists: false,
    })
    expect(precheck).toEqual({ status: "missing-workflow", workflow: "ci.yml" })
    expect(isCiTarget(precheck)).toBe(false)
    expect(describeCiPrecheck(precheck)).toBe(
      "ワークフローがありません: ci.yml",
    )
  })

  it("ワークフローを確かめていなければ、問題なしで対象", () => {
    const precheck = evaluateCiPrecheck({
      branch: "main",
      branchExists: true,
      workflow: undefined,
      workflowExists: undefined,
    })
    expect(precheck).toEqual({ status: "clear" })
    expect(isCiTarget(precheck)).toBe(true)
  })
})

describe("describeCiRunStatus", () => {
  it("6つの状態を中立語にし、CiRun が無ければ「実行なし」", () => {
    expect(
      (
        [
          "waiting",
          "running",
          "succeeded",
          "failed",
          "canceled",
          "other",
        ] as const
      ).map(describeCiRunStatus),
    ).toEqual(["待機中", "実行中", "成功", "失敗", "キャンセル", "その他"])
    expect(describeCiRunStatus(undefined)).toBe("実行なし")
  })
})

describe("computeCiPreviewRow", () => {
  it("ブランチが無ければ、ほかを引かずに対象外にする", async () => {
    const { value, calls } = adapter({ branch: undefined })
    const row = await computeCiPreviewRow(value, repository, {
      branch: "gone",
      workflow: "ci.yml",
      workflowRequirement: "required",
    })
    expect(row.precheck).toEqual({ status: "missing-branch", branch: "gone" })
    expect(row.latest).toBeUndefined()
    expect(calls).toEqual(["findBranch"])
  })

  it("ワークフローが要るときだけワークフローを確かめる", async () => {
    const required = adapter({ workflow: false })
    const requiredRow = await computeCiPreviewRow(required.value, repository, {
      branch: "main",
      workflow: "ci.yml",
      workflowRequirement: "required",
    })
    expect(requiredRow.precheck.status).toBe("missing-workflow")
    expect(required.calls).toContain("findWorkflow")

    const none = adapter({ workflow: false })
    const noneRow = await computeCiPreviewRow(none.value, repository, {
      branch: "main",
      workflow: "ci.yml",
      workflowRequirement: "none",
    })
    expect(noneRow.precheck).toEqual({ status: "clear" })
    expect(none.calls).not.toContain("findWorkflow")
  })

  it("直近の CiRun が無いブランチは latest が undefined", async () => {
    const { value } = adapter({ latest: undefined })
    const row = await computeCiPreviewRow(value, repository, {
      branch: "main",
      workflow: undefined,
      workflowRequirement: "none",
    })
    expect(row.latest).toBeUndefined()
    expect(describeCiRunStatus(row.latest?.status)).toBe("実行なし")
  })
})

describe("computeCiStatusRow", () => {
  it("ブランチの有無を見ず、直近の CiRun だけ引く", async () => {
    const { value, calls } = adapter()
    const row = await computeCiStatusRow(value, repository, "main")
    expect(row).toEqual({ repository, branch: "main", latest: run })
    expect(calls).toEqual(["findLatestCiRun"])
  })
})
