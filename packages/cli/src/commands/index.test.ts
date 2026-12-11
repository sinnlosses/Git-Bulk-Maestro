import { readdirSync } from "node:fs"
import { Command } from "commander"
import { describe, expect, it } from "vitest"
import { registerCommands } from "./index"

// このディレクトリの、コマンドを定義するファイルの名前(拡張子なし)。
function commandFileNames(): string[] {
  return readdirSync(import.meta.dirname)
    .filter((file) => file.endsWith(".ts"))
    .filter((file) => !file.endsWith(".test.ts") && file !== "index.ts")
    .map((file) => file.slice(0, -".ts".length))
}

describe("registerCommands", () => {
  it("このディレクトリのコマンドのファイルを、ファイル名と同じ名前のコマンドとしてすべて登録する", () => {
    const program = new Command()

    registerCommands(program)

    expect(program.commands.map((command) => command.name()).sort()).toEqual(
      commandFileNames().sort(),
    )
  })

  it("子を持たないすべてのサブコマンドの --help に、例を載せる", () => {
    const program = new Command()
    registerCommands(program)

    const leaves = (command: Command): Command[] =>
      command.commands.length === 0
        ? [command]
        : command.commands.flatMap(leaves)
    const withoutExample = leaves(program).filter((command) => {
      let help = ""
      command.configureOutput({ writeOut: (text) => (help += text) })
      command.outputHelp()
      return !help.includes("\n例:\n")
    })

    expect(withoutExample.map((command) => command.name())).toEqual([])
  })
})
