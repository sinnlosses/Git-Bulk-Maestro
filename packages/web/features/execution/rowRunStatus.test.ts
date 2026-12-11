import type { RepositoryRef } from "@git-bulk-maestro/core"
import { describe, expect, it } from "vitest"
import { mergeRowRunStatuses } from "./rowRunStatus"
import type { WriteRun, WriteRunItem, WriteRunOutcome } from "./types"

const repo1: RepositoryRef = { namespace: "acme", name: "repo-1" }
const repo2: RepositoryRef = { namespace: "acme", name: "repo-2" }

function item(repository: RepositoryRef): WriteRunItem {
  return {
    repository,
    input: { kind: "create-tag", ref: "main", name: "v1.0.0" },
  }
}

function run(
  items: readonly RepositoryRef[],
  outcomes: readonly WriteRunOutcome[],
): WriteRun {
  return {
    id: "run",
    operationLabel: "タグ作成",
    startedAt: new Date("2026-09-14T00:00:00.000Z"),
    items: items.map(item),
    outcomes,
  }
}

const succeeded: WriteRunOutcome = {
  status: "fulfilled",
  repository: repo1,
  value: {
    kind: "create-tag",
    value: { name: "v1.0.0", commitSha: "abc", webUrl: undefined },
  },
}

describe("mergeRowRunStatuses", () => {
  it("結果が届いていない行は処理中、届いた行は成否にする", () => {
    const result = mergeRowRunStatuses({}, run([repo1, repo2], [succeeded]))

    expect(result).toEqual({
      "acme/repo-1": {
        status: "succeeded",
        doneLabel: "作成済み",
        artifactName: "v1.0.0",
        artifactUrl: undefined,
      },
      "acme/repo-2": { status: "pending" },
    })
  })

  it("成功した行の語は、結果の種別の操作が決める", () => {
    const changed: WriteRunOutcome = {
      status: "fulfilled",
      repository: repo1,
      value: {
        kind: "change-default-branch",
        value: { previous: "develop", current: "main" },
      },
    }

    const result = mergeRowRunStatuses({}, run([repo1], [changed]))

    expect(result["acme/repo-1"]).toMatchObject({
      status: "succeeded",
      doneLabel: "変更済み",
    })
  })

  it("失敗分のみの再実行では、前の実行で成功した行を残す", () => {
    const first = mergeRowRunStatuses(
      {},
      run(
        [repo1, repo2],
        [
          succeeded,
          { status: "rejected", repository: repo2, reason: "403 Forbidden" },
        ],
      ),
    )

    const retry = mergeRowRunStatuses(first, run([repo2], []))

    expect(retry["acme/repo-1"]?.status).toBe("succeeded")
    expect(retry["acme/repo-2"]).toEqual({ status: "pending" })
  })
})
