import type { RepositoryRef } from "../domain/types"

const DEFAULT_CONCURRENCY = 8

/** リポジトリ1件に対する操作の結果。失敗しても例外にせず、結果として持ち回る。 */
export type BulkOutcome<T> =
  | { status: "fulfilled"; repository: RepositoryRef; value: T }
  | { status: "rejected"; repository: RepositoryRef; reason: string }

export interface BulkReport<T> {
  /** 入力と同じ順。進捗の通知順(`onOutcome`)は完了順なので一致しない。 */
  outcomes: BulkOutcome<T>[]
  succeeded: number
  failed: number
}

export interface RunBulkOptions<T> {
  /** 同時実行数。既定値 8。 */
  concurrency?: number
  /** 1件終わるたびに完了順で呼ばれる。進捗表示に使う。 */
  onOutcome?: (outcome: BulkOutcome<T>) => void
}

export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * 複数リポジトリに対して同じ操作を並行実行し、成否をまとめて返す。
 *
 * 1件の失敗で全体を止めないのが一括操作の前提なので、例外は投げずに
 * `BulkOutcome` の `rejected` として記録し、残りの対象を続行する。
 */
export async function runBulk<T>(
  repositories: readonly RepositoryRef[],
  operation: (repository: RepositoryRef) => Promise<T>,
  options: RunBulkOptions<T> = {},
): Promise<BulkReport<T>> {
  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY)
  const slots: (BulkOutcome<T> | undefined)[] = repositories.map(
    () => undefined,
  )
  let nextIndex = 0

  async function worker(): Promise<void> {
    for (;;) {
      const index = nextIndex
      nextIndex += 1
      const repository = repositories[index]
      if (repository === undefined) return

      let outcome: BulkOutcome<T>
      try {
        outcome = {
          status: "fulfilled",
          repository,
          value: await operation(repository),
        }
      } catch (error) {
        outcome = { status: "rejected", repository, reason: reasonOf(error) }
      }

      slots[index] = outcome
      options.onOutcome?.(outcome)
    }
  }

  const workerCount = Math.min(concurrency, repositories.length)
  await Promise.all(Array.from({ length: workerCount }, () => worker()))

  const outcomes = slots.filter(
    (outcome): outcome is BulkOutcome<T> => outcome !== undefined,
  )

  return {
    outcomes,
    succeeded: outcomes.filter((outcome) => outcome.status === "fulfilled")
      .length,
    failed: outcomes.filter((outcome) => outcome.status === "rejected").length,
  }
}
