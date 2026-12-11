import type { Command } from "commander"
import registerBranchCommands from "./branch"
import registerCiCommands from "./ci"
import registerConnectionCommands from "./connection"
import registerChangeRequestCommands from "./cr"
import registerDefaultBranchCommands from "./default-branch"
import registerDiffCommands from "./diff"
import registerNamespaceCommands from "./namespace"
import registerRefCommands from "./ref"
import registerRepoCommands from "./repo"
import registerTagCommands from "./tag"

/**
 * サブコマンドの登録口。
 *
 * 1操作 = このディレクトリの1ファイルとし、`program.command(...)` を組み立てて返す
 * 関数を default export する。ファイル名はコマンド名と同じにする(ここへの登録漏れを
 * `index.test.ts` がファイルの一覧と突き合わせて見つけるため)。ここではその関数を並べるだけにして、操作のロジックは
 * `@git-bulk-maestro/core` 側に置く(CLI と Web で共有するため)。
 *
 * 提供する一括操作は `docs/requirements.md`「画面と CLI の対応」で決まっている。
 */
const registrars: ((program: Command) => void)[] = [
  registerRepoCommands,
  registerTagCommands,
  registerBranchCommands,
  registerChangeRequestCommands,
  registerCiCommands,
  registerDefaultBranchCommands,
  registerDiffCommands,
  registerRefCommands,
  registerConnectionCommands,
  registerNamespaceCommands,
]

export function registerCommands(program: Command): void {
  for (const register of registrars) register(program)
}
