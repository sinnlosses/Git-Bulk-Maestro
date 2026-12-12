import type { z } from "zod"

/**
 * `localStorage` の読み書きの入口。プライベートウィンドウやサイトデータのブロックで
 * 触れないときも、読みは `undefined`・書きは何もしないで返し、画面と実行を止めない。
 */

/** JSON 文字列を schema で検査して読む。JSON でない・形が合わないときは `undefined`。 */
export function parseJson<T extends z.ZodType>(
  raw: string,
  schema: T,
): z.output<T> | undefined {
  try {
    const result = schema.safeParse(JSON.parse(raw))
    return result.success ? result.data : undefined
  } catch {
    return undefined
  }
}

export function readText(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

export function readJson<T extends z.ZodType>(
  key: string,
  schema: T,
): z.output<T> | undefined {
  const raw = readText(key)
  return raw === undefined ? undefined : parseJson(raw, schema)
}

export function writeText(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 容量超過などで書けなくても、このセッション中はメモリ上の値を使う
  }
}

export function writeJson(key: string, value: unknown): void {
  writeText(key, JSON.stringify(value))
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // 失敗しても致命的ではない(次回起動時に古い値が残るだけ)
  }
}
