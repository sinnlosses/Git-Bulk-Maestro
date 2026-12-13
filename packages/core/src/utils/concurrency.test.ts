import { describe, expect, it } from "vitest"
import { createConcurrencyLimit, forEachConcurrently } from "./concurrency"

function numbers(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index)
}

describe("forEachConcurrently", () => {
  it("全件を1回ずつ処理し、項目と位置を渡す", async () => {
    const seen: [number, number][] = []

    await forEachConcurrently(numbers(5), 2, async (item, index) => {
      seen.push([item, index])
    })

    expect(seen.sort()).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ])
  })

  it("同時実行数が NaN でも全件を処理する", async () => {
    const seen: number[] = []

    await forEachConcurrently(numbers(4), Number.NaN, async (item) => {
      seen.push(item)
    })

    expect(seen.sort()).toEqual([0, 1, 2, 3])
  })

  it("同時実行数を超えない", async () => {
    let running = 0
    let peak = 0

    await forEachConcurrently(numbers(10), 3, async () => {
      running += 1
      peak = Math.max(peak, running)
      for (let tick = 0; tick < 5; tick += 1) await Promise.resolve()
      running -= 1
    })

    expect(peak).toBe(3)
  })

  it("件数が同時実行数より少なくても全件を処理して終わる", async () => {
    const seen: number[] = []

    await forEachConcurrently(numbers(2), 8, async (item) => {
      seen.push(item)
    })

    expect(seen.sort()).toEqual([0, 1])
  })

  it("0 件でも終わる", async () => {
    await expect(
      forEachConcurrently([], 4, async () => {
        throw new Error("呼ばれない")
      }),
    ).resolves.toBeUndefined()
  })
})

describe("createConcurrencyLimit", () => {
  it("呼び出しをまたいでも同時に走る数を上限までにする", async () => {
    const limit = createConcurrencyLimit(2)
    let running = 0
    let peak = 0

    await Promise.all(
      numbers(6).map(() =>
        limit(async () => {
          running += 1
          peak = Math.max(peak, running)
          for (let tick = 0; tick < 3; tick += 1) await Promise.resolve()
          running -= 1
        }),
      ),
    )

    expect(peak).toBe(2)
  })

  it("タスクの結果を返し、失敗しても後続を止めない", async () => {
    const limit = createConcurrencyLimit(1)

    const failed = limit(async () => {
      throw new Error("boom")
    })
    const next = limit(async () => "ok")

    await expect(failed).rejects.toThrow("boom")
    await expect(next).resolves.toBe("ok")
  })
})
