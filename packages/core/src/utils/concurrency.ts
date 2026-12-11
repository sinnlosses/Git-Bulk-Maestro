/**
 * `items` の全件に `handler` を、同時に走る数を `concurrency` までにして回す。
 * 処理の完了順は入力順と一致しない。`handler` が投げた例外はそのまま呼び出し側へ伝わる。
 */
export async function forEachConcurrently<T>(
  items: readonly T[],
  concurrency: number,
  handler: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let nextIndex = 0

  async function worker(): Promise<void> {
    for (;;) {
      const index = nextIndex
      nextIndex += 1
      if (index >= items.length) return
      await handler(items[index] as T, index)
    }
  }

  const limit = Number.isNaN(concurrency) ? 1 : Math.max(1, concurrency)
  const workerCount = Math.min(limit, items.length)
  await Promise.all(Array.from({ length: workerCount }, () => worker()))
}
