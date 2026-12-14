import { CommanderError } from "commander"
import { describe, expect, it } from "vitest"
import { createProgram } from "./program"

/** 実物のコマンドを `argv` で動かし、標準エラーに出た文面と終了コードを返す。 */
async function run(
  args: string[],
): Promise<{ stderr: string; exitCode: number | undefined }> {
  let stderr = ""
  const program = createProgram({
    configure: (root) => {
      root.exitOverride()
      root.configureOutput({
        writeOut: () => {},
        writeErr: (text) => {
          stderr += text
        },
      })
    },
  })
  try {
    await program.parseAsync(["node", "gcon", ...args])
    return { stderr, exitCode: undefined }
  } catch (error) {
    if (error instanceof CommanderError) {
      return { stderr, exitCode: error.exitCode }
    }
    throw error
  }
}

/** `args` のあとに `--help` を付けて出る標準出力の文面。 */
async function helpOf(args: string[]): Promise<string> {
  let stdout = ""
  const program = createProgram({
    configure: (root) => {
      root.exitOverride()
      root.configureOutput({
        writeOut: (text) => {
          stdout += text
        },
        writeErr: () => {},
      })
    },
  })
  await program.parseAsync(["node", "gcon", ...args, "--help"]).catch(() => {})
  return stdout
}

describe("サブコマンドの --help", () => {
  it.each([[["tag", "create"]], [["namespace", "list"]]])(
    "%j に共通のオプションが出る",
    async (args) => {
      const help = await helpOf(args)

      expect(help).toContain("--namespace <name>")
      expect(help).toContain("--dry-run")
    },
  )
})

describe("createProgram の入力の検証", () => {
  it.each([
    [["branch", "create", "--from", "", "--pattern", "x"], "--from"],
    [["branch", "create", "--from", "main", "--pattern", "   "], "--pattern"],
    [["tag", "create", "--ref", "main", "--pattern", ""], "--pattern"],
    [["cr", "create", "--source", "", "--title", "t"], "--source"],
    [["default-branch", "set", "--branch", ""], "--branch"],
    [["ci", "run", "--ref", ""], "--ref"],
    [["diff", "--base", ""], "--base"],
  ])("%j は action に入る前に止まる", async (args, name) => {
    const result = await run(args)

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain(`${name} に空の値は指定できません`)
  })

  it("グローバルのオプションの空の値も止める", async () => {
    const result = await run(["--namespace", "", "repo", "list"])

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain("--namespace に空の値は指定できません")
  })

  it("--description だけは空を許す", async () => {
    const result = await run([
      "cr",
      "create",
      "--source",
      "",
      "--title",
      "t",
      "--description",
      "",
    ])

    expect(result.stderr).not.toContain("--description")
    expect(result.stderr).toContain("--source に空の値は指定できません")
  })
})
