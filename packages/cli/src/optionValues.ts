import type { Command } from "commander"

/**
 * 空の値を許す、値を取るオプション(長い名前で書く)。ここに無いオプションは、空か空白だけの値を
 * 入力の誤りにする。
 */
const EMPTY_ALLOWED_OPTIONS: readonly string[] = ["--description"]

/** `--concurrency` の値を 1 以上の整数に直す。直せない値は `undefined`。 */
export function parseConcurrency(text: string): number | undefined {
  if (!/^\d+$/.test(text.trim())) return undefined
  const value = Number(text)
  return Number.isSafeInteger(value) && value >= 1 ? value : undefined
}

/** コマンドと、その祖先(グローバルのオプションを持つ)をたどる。 */
function commandChain(command: Command): Command[] {
  const chain: Command[] = []
  for (let current: Command | null = command; current; ) {
    chain.push(current)
    current = current.parent
  }
  return chain
}

function valuesOf(value: unknown): string[] {
  if (typeof value === "string") return [value]
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string")
  }
  return []
}

/**
 * 実行するコマンドの、コマンドラインで渡された値を検証する。誤りがあれば文面を返す。
 * 値を取るすべてのオプション(グローバルを含む)を、オプションの定義から拾うので、コマンドを足しても
 * 検証が漏れない。
 */
export function findOptionValueError(command: Command): string | undefined {
  for (const owner of commandChain(command)) {
    for (const option of owner.options) {
      if (!option.required && !option.optional) continue
      const key = option.attributeName()
      if (owner.getOptionValueSource(key) !== "cli") continue

      const name = option.long ?? option.short ?? key
      const values = valuesOf(owner.getOptionValue(key))

      if (
        !EMPTY_ALLOWED_OPTIONS.includes(name) &&
        values.some((value) => value.trim() === "")
      ) {
        return `${name} に空の値は指定できません`
      }

      if (
        name === "--concurrency" &&
        values.some((value) => parseConcurrency(value) === undefined)
      ) {
        return `--concurrency には 1 以上の整数を指定してください: ${values.join(",")}`
      }
    }
  }
  return undefined
}
