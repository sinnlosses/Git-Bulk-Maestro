import { Command } from "commander"
import { describe, expect, it } from "vitest"
import { findOptionValueError } from "./optionValues"

function parse(args: string[]): Command {
  const program = new Command()
  program.option("--global <v>")
  const sub = program
    .command("sub")
    .option("--name <v>")
    .option("--description <v>")
    .option("--input <kv>", "", (value: string, prev: string[] = []) => [
      ...prev,
      value,
    ])
    .option("--flag")
    .option("--concurrency <count>")
    .action(() => {})
  program.parse(["node", "gcon", ...args])
  return sub
}

describe("findOptionValueError", () => {
  it.each([
    [["sub", "--name", ""], "--name"],
    [["sub", "--name", "  "], "--name"],
    [["--global", "", "sub"], "--global"],
    [["sub", "--input", "a=b", "--input", ""], "--input"],
  ])("%j は空の値の誤りにする", (args, name) => {
    expect(findOptionValueError(parse(args))).toBe(
      `${name} に空の値は指定できません`,
    )
  })

  it.each(["abc", "0", "-3", "2.5", "1e2"])(
    "--concurrency %s は誤りにする",
    (value) => {
      expect(findOptionValueError(parse(["sub", "--concurrency", value]))).toBe(
        `--concurrency には 1 以上の整数を指定してください: ${value}`,
      )
    },
  )

  it.each(["1", "16"])("--concurrency %s は通す", (value) => {
    expect(
      findOptionValueError(parse(["sub", "--concurrency", value])),
    ).toBeUndefined()
  })

  it("--description の空と、値のある場合・値を取らない場合は通す", () => {
    expect(
      findOptionValueError(parse(["sub", "--description", ""])),
    ).toBeUndefined()
    expect(
      findOptionValueError(parse(["sub", "--name", " a ", "--flag"])),
    ).toBeUndefined()
    expect(findOptionValueError(parse(["sub"]))).toBeUndefined()
  })
})
