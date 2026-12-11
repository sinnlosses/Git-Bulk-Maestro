/**
 * リポジトリごとの結果を集める読み取りの状態。書き込み操作のプレビューも同じ状態を通る。
 *
 * `ready` のときの中身(`Ready`)は使う側が決める(集めた結果と、取得を始めた時点の入力の控え)。
 */
export type BulkReadState<Ready extends object> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "empty" }
  | ({ status: "ready" } & Ready)

/**
 * 状態と、最後に始めた(または破棄した)取得の通し番号。
 *
 * 取得を始め直すか破棄するたびに番号を進め、その番号と違う取得の応答は古い応答として無視する
 * (入力を変えて作り直した後に、前の取得の応答で画面が上書きされないようにするため)。
 */
export interface BulkReadMachine<Ready extends object> {
  requestId: number
  state: BulkReadState<Ready>
}

/** 取得の応答。対象が 0 件なら `empty`。 */
export type BulkReadSettlement<Ready extends object> =
  | { status: "ready"; value: Ready }
  | { status: "empty" }
  | { status: "error"; message: string }

export function initialBulkRead<
  Ready extends object,
>(): BulkReadMachine<Ready> {
  return { requestId: 0, state: { status: "idle" } }
}

/** 取得を始める。返した値の `requestId` が、この取得の応答を渡すときの番号になる。 */
export function startBulkRead<Ready extends object>(
  machine: BulkReadMachine<Ready>,
): BulkReadMachine<Ready> {
  return { requestId: machine.requestId + 1, state: { status: "loading" } }
}

/** 出ている結果を捨てる。進行中の取得の応答も、以後は無視する。 */
export function discardBulkRead<Ready extends object>(
  machine: BulkReadMachine<Ready>,
): BulkReadMachine<Ready> {
  return { requestId: machine.requestId + 1, state: { status: "idle" } }
}

/** `requestId` の取得が、まだ最後に始めた取得か。 */
export function isCurrentBulkRead<Ready extends object>(
  machine: BulkReadMachine<Ready>,
  requestId: number,
): boolean {
  return machine.requestId === requestId
}

/** 取得の応答を反映する。古い取得の応答なら、受け取った値をそのまま返す。 */
export function settleBulkRead<Ready extends object>(
  machine: BulkReadMachine<Ready>,
  requestId: number,
  settlement: BulkReadSettlement<Ready>,
): BulkReadMachine<Ready> {
  if (!isCurrentBulkRead(machine, requestId)) return machine
  switch (settlement.status) {
    case "ready":
      return { requestId, state: { status: "ready", ...settlement.value } }
    case "empty":
      return { requestId, state: { status: "empty" } }
    case "error":
      return {
        requestId,
        state: { status: "error", message: settlement.message },
      }
  }
}
