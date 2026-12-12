import { DEFAULT_CONCURRENCY } from "@git-bulk-maestro/core"
import { Command } from "commander"
import { registerCommands } from "./commands"
import { findOptionValueError } from "./optionValues"

const VERSION = "0.0.1"

export interface CreateProgramOptions {
  /**
   * サブコマンドの登録より前に呼ぶ。サブコマンドは作成時に親の出力と終了の設定を引き継ぐので、
   * テストが `exitOverride()` と `configureOutput()` を掛ける場所にする。
   */
  configure?: (program: Command) => void
}

/** グローバルのオプション・コマンドの登録・入力の検証のフックを持つ `gbm` のプログラムを作る。 */
export function createProgram(options: CreateProgramOptions = {}): Command {
  const program = new Command()

  program
    .name("gbm")
    .description(
      "GitHub / GitLab の複数リポジトリに対して操作を一括実行する(Git Bulk Maestro)",
    )
    .version(VERSION, "-v, --version")
    .option("--namespace <name>", "対象 Namespace")
    .option(
      "--repos <names>",
      "対象リポジトリをカンマ区切りで絞り込む(例: a,b。省略時は Namespace 内の全リポジトリ)",
    )
    .option("--dry-run", "実際には変更せず、実行内容だけを表示する", false)
    .option("--concurrency <count>", "同時実行数", String(DEFAULT_CONCURRENCY))

  program.configureHelp({ showGlobalOptions: true })

  options.configure?.(program)
  registerCommands(program)

  program.hook("preAction", (_thisCommand, actionCommand) => {
    const message = findOptionValueError(actionCommand)
    if (message !== undefined) actionCommand.error(message, { exitCode: 1 })
  })

  return program
}
