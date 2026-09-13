import type { Command } from "commander"

/**
 * サブコマンドの登録口。
 *
 * 1操作 = このディレクトリの1ファイルとし、`program.command(...)` を組み立てて返す
 * 関数を default export する。ここではその関数を並べるだけにして、操作のロジックは
 * `@git-bulk-maestro/core` 側に置く(CLI と Web で共有するため)。
 *
 * 提供する一括操作は未決のため、現時点では空。
 * `docs/architecture.md`「まだ決まっていないこと」を参照。
 */
const registrars: ((program: Command) => void)[] = []

export function registerCommands(program: Command): void {
  for (const register of registrars) register(program)
}
