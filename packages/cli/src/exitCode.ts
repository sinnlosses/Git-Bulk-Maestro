import {
  ConnectionError,
  connectionFailureGuidance,
} from "@git-bulk-maestro/core"
import { ConnectionConfigError } from "./connection"

/**
 * CLI の終了コード(`docs/requirements.md`「CLI の終了コード」)。
 *
 * - 0: 成功(対象が0件の場合を含む)
 * - 1: 実行できなかった(入力の誤り・接続の失敗・`--yes` の不足)
 * - 2: 実行したが、1件以上のリポジトリで失敗した
 */
export type ExitCode = 0 | 1 | 2

/**
 * 入力の誤りで実行できなかったことを表す例外。メッセージは利用者にそのまま見せる文面にする。
 * 投げると `exitCodeOf()` が標準エラーにメッセージを出して終了コード 1 にする。
 */
export class UsageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "UsageError"
  }
}

/** リポジトリ単位の失敗が1件でもあれば 2、無ければ 0。 */
export function exitCodeForFailures(failedCount: number): ExitCode {
  return failedCount > 0 ? 2 : 0
}

/**
 * コマンドの本体を走らせ、終了コードを返す。実行できなかった理由(入力の誤り・接続設定の不足・
 * 接続の失敗)は、スタックトレースではなく理由だけを標準エラーに出して 1 にする。
 * テストはこの関数でプロセスを終了させずに終了コードを観測する。
 */
export async function exitCodeOf(
  run: () => Promise<ExitCode>,
): Promise<ExitCode> {
  try {
    return await run()
  } catch (error) {
    if (
      error instanceof UsageError ||
      error instanceof ConnectionConfigError ||
      error instanceof ConnectionError
    ) {
      console.error(error.message)
      if (error instanceof ConnectionError) {
        const guidance = connectionFailureGuidance(error.kind)
        if (guidance !== undefined) console.error(guidance)
      }
      return 1
    }
    throw error
  }
}

/**
 * commander の action に渡す形にする。終了コードを設定するのはここだけ。
 *
 * `process.exit()` ではなく `process.exitCode` を設定するのは、書き込み途中の標準出力を
 * 切らずに、出力し終えてから終了させるため。
 */
export function commandAction<Args extends unknown[]>(
  run: (...args: Args) => Promise<ExitCode>,
): (...args: Args) => Promise<void> {
  return async (...args) => {
    process.exitCode = await exitCodeOf(() => run(...args))
  }
}
