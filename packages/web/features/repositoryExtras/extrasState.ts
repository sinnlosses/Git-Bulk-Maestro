import type { RepositoryExtras } from "@git-bulk-maestro/core"

/** ダッシュボードの1行の、追加の取得の状態。 */
export type RowExtras =
  | { status: "loading" }
  | { status: "loaded"; extras: RepositoryExtras }

/**
 * 行ごとの追加の取得の状態と、最後に始めた(または破棄した)取得の通し番号。
 *
 * 取得を始め直すか破棄するたびに番号を進め、その番号と違う取得の応答は古い応答として無視する
 * (一覧を取り直したあとに、前の取得の応答で画面が上書きされないようにするため)。
 */
export interface ExtrasMachine {
  requestId: number
  rows: ReadonlyMap<string, RowExtras>
}

export function initialExtras(): ExtrasMachine {
  return { requestId: 0, rows: new Map() }
}

/** 取得を始める。全行を取得中にし、返した値の `requestId` が応答を渡すときの番号になる。 */
export function startExtras(
  machine: ExtrasMachine,
  paths: readonly string[],
): ExtrasMachine {
  return {
    requestId: machine.requestId + 1,
    rows: new Map(paths.map((path) => [path, { status: "loading" as const }])),
  }
}

/** 出ている結果を捨てる。進行中の取得の応答も、以後は無視する。 */
export function discardExtras(machine: ExtrasMachine): ExtrasMachine {
  return { requestId: machine.requestId + 1, rows: new Map() }
}

/** `requestId` の取得が、まだ最後に始めた取得か。 */
export function isCurrentExtras(
  machine: ExtrasMachine,
  requestId: number,
): boolean {
  return machine.requestId === requestId
}

/** 1行の応答を反映する。古い取得の応答なら、受け取った機械をそのまま返す。 */
export function settleExtras(
  machine: ExtrasMachine,
  requestId: number,
  path: string,
  extras: RepositoryExtras,
): ExtrasMachine {
  if (!isCurrentExtras(machine, requestId)) return machine
  const rows = new Map(machine.rows)
  rows.set(path, { status: "loaded", extras })
  return { requestId, rows }
}
