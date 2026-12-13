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

/**
 * 呼び出しをまたいで同時に走る数を `concurrency` までにする関数を作る。
 * 超えた呼び出しは、先に走る呼び出しが終わった順に始まる。
 */
export function createConcurrencyLimit(
  concurrency: number,
): <T>(task: () => Promise<T>) => Promise<T> {
  const limit = Number.isNaN(concurrency) ? 1 : Math.max(1, concurrency)
  let running = 0
  const waiting: (() => void)[] = []

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running >= limit) {
      await new Promise<void>((resolve) => waiting.push(resolve))
    }
    running += 1
    try {
      return await task()
    } finally {
      running -= 1
      waiting.shift()?.()
    }
  }
}
