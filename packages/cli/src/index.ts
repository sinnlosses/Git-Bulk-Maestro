#!/usr/bin/env tsx
import { Command } from "commander"
import { registerCommands } from "./commands"

const VERSION = "0.0.1"

const program = new Command()

program
  .name("gbm")
  .description(
    "GitHub / GitLab の複数リポジトリに対して操作を一括実行する(Git Bulk Maestro)",
  )
  .version(VERSION, "-v, --version")
  .option("--targets <path>", "対象リポジトリ定義ファイルのパス")
  .option("--dry-run", "実際には変更せず、実行内容だけを表示する", false)
  .option(
    "--concurrency <count>",
    "同時実行数",
    (value) => Number.parseInt(value, 10),
    8,
  )

registerCommands(program)

program.parse(process.argv)

if (program.args.length === 0) program.help()
