import type { Command } from "commander"

/**
 * サブコマンドの登録口。
 *
 * 1操作 = このディレクトリの1ファイルとし、`program.command(...)` を組み立てて返す
 * 関数を default export する。ここではその関数を並べるだけにして、操作のロジックは
 * `@git-bulk-maestro/core` 側に置く(CLI と Web で共有するため)。
 *
 * 提供する一括操作は `docs/requirements.md`「画面と CLI の対応」で決まっている
 * (`gbm repo list` と `gbm tag create` は後続タスクで追加する)。現時点ではまだ
 * サブコマンドを1つも登録していないため空。
 */
const registrars: ((program: Command) => void)[] = []

export function registerCommands(program: Command): void {
  for (const register of registrars) register(program)
}
