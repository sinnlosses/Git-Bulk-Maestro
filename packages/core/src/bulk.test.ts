import { describe, expect, it } from "vitest"
import { runBulk } from "./bulk"
import type { RepositoryRef } from "./forge/types"

function repos(count: number): RepositoryRef[] {
  return Array.from({ length: count }, (_, index) => ({
    forge: index % 2 === 0 ? ("github" as const) : ("gitlab" as const),
    namespace: "acme",
    name: `repo-${index}`,
  }))
}

describe("runBulk", () => {
  it("入力と同じ順で結果を返す", async () => {
    const report = await runBulk(
      repos(5),
      async (repository) => repository.name,
      {
        concurrency: 3,
      },
    )

    expect(report.outcomes.map((outcome) => outcome.repository.name)).toEqual([
      "repo-0",
      "repo-1",
      "repo-2",
      "repo-3",
      "repo-4",
    ])
    expect(report.succeeded).toBe(5)
    expect(report.failed).toBe(0)
  })

  it("1件失敗しても残りを続行し、理由を記録する", async () => {
    const report = await runBulk(repos(3), async (repository) => {
      if (repository.name === "repo-1") throw new Error("403 Forbidden")
      return repository.name
    })

    expect(report.succeeded).toBe(2)
    expect(report.failed).toBe(1)
    expect(report.outcomes[1]).toEqual({
      status: "rejected",
      repository: expect.objectContaining({ name: "repo-1" }),
      reason: "403 Forbidden",
    })
  })

  it("同時実行数が concurrency を超えない", async () => {
    let running = 0
    let peak = 0

    await runBulk(
      repos(10),
      async () => {
        running += 1
        peak = Math.max(peak, running)
        // core は DOM / Node の API を型として持たないので、待ちはマイクロタスクで作る。
        // 3 並列なら 3 つの worker が running を増やしてから最初の再開が起きる。
        await Promise.resolve()
        running -= 1
      },
      { concurrency: 3 },
    )

    expect(peak).toBe(3)
  })
})
