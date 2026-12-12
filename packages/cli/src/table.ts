import { sumBy } from "remeda"

// 全角文字は端末上で2桁ぶんの幅を取るため、文字数で詰める `padEnd` では列が揃わない。
const WIDE_CHARACTER =
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/

export function displayWidth(text: string): number {
  return sumBy([...text], (character) =>
    WIDE_CHARACTER.test(character) ? 2 : 1,
  )
}

export function padCell(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - displayWidth(text)))
}

export function printTable(rows: readonly (readonly string[])[]): void {
  const header = rows[0]
  if (header === undefined) return

  const widths = header.map((_, columnIndex) =>
    Math.max(...rows.map((row) => displayWidth(row[columnIndex] ?? ""))),
  )

  for (const row of rows) {
    console.log(
      row
        .map((cell, columnIndex) => padCell(cell, widths[columnIndex] ?? 0))
        .join("  "),
    )
  }
}
