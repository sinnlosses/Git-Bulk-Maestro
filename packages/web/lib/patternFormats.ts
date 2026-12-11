import type { DateFormat, DateTimeFormat } from "@git-bulk-maestro/core"

/** パターンの `{date}` の書式の選択肢。 */
export const DATE_FORMAT_OPTIONS: readonly DateFormat[] = [
  "YYYY-MM-DD",
  "YYYYMMDD",
  "YY.MM.DD",
]

/** パターンの `{datetime}` の書式の選択肢。 */
export const DATETIME_FORMAT_OPTIONS: readonly DateTimeFormat[] = [
  "YYYY-MM-DD-HHmm",
  "YYYYMMDD-HHmm",
]

// `<select>` の `onChange` は素の `string` しかくれないため、一覧に含まれるかを確かめてから使う。
export function isDateFormat(value: string): value is DateFormat {
  return DATE_FORMAT_OPTIONS.some((option) => option === value)
}

export function isDateTimeFormat(value: string): value is DateTimeFormat {
  return DATETIME_FORMAT_OPTIONS.some((option) => option === value)
}
