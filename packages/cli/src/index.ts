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
  .option("--namespace <name>", "対象 Namespace")
  .option(
    "--repos <names>",
    "対象リポジトリをカンマ区切りで絞り込む(例: a,b。省略時は Namespace 内の全リポジトリ)",
  )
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
