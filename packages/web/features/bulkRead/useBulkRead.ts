"use client"

import {
  type BulkReport,
  ConnectionError,
  createPlatformAdapter,
  type RepositoryRef,
  type RepositorySummary,
  runBulk,
} from "@git-bulk-maestro/core"
import { useCallback, useEffect, useRef, useState } from "react"
import { useConnection } from "../connection"
import { useNamespace } from "../namespace"
import {
  type BulkReadMachine,
  type BulkReadSettlement,
  type BulkReadState,
  discardBulkRead,
  initialBulkRead,
  isCurrentBulkRead,
  settleBulkRead,
  startBulkRead,
} from "./readState"

/** 1リポジトリぶんを読むときに渡すアダプタ。 */
export type ReadAdapter = ReturnType<typeof createPlatformAdapter>

/** 取得が終わったときの中身。始めた時点の入力の控え(`Snapshot`)と、リポジトリごとの結果。 */
export type BulkReadResult<Row, Snapshot extends object> = Snapshot & {
  report: BulkReport<Row>
}

export interface BulkReadRequest<Row, Snapshot extends object> {
  /** 結果と一緒に持つ、取得を始めた時点の入力の控え。 */
  snapshot: Snapshot
  /** 1リポジトリぶんを読む。失敗はそのリポジトリの取得失敗として結果に残る。 */
  readRow: (adapter: ReadAdapter, repository: RepositoryRef) => Promise<Row>
}

export interface BulkRead<Row, Snapshot extends object> {
  state: BulkReadState<BulkReadResult<Row, Snapshot>>
  /** 接続と Namespace が揃っていなければ何もしない。 */
  start: (request: BulkReadRequest<Row, Snapshot>) => void
  discard: () => void
}

// 読む対象のリポジトリ。一覧の取得に失敗した行は外す(リポジトリ参照だけを返す軽量な一覧
// 関数が `core` に無いため、`listRepositories()` の成功した行を使う)。
function readTargets(listing: BulkReport<RepositorySummary>): RepositoryRef[] {
  return listing.outcomes
    .filter((outcome) => outcome.status === "fulfilled")
    .map((outcome) => outcome.repository)
}

function errorMessage(error: unknown): string {
  return error instanceof ConnectionError ? error.message : String(error)
}

/**
 * 選択中の Namespace のリポジトリごとに結果を集める読み取りの土台。
 *
 * 古い応答の無視と、接続か Namespace が変わったときの破棄をここで持つ。`onReset` は取得を
 * 始めたときと破棄したときに呼ばれる(結果に紐づく使う側の状態を一緒に捨てるため)。
 * 同じ関数を渡し続けること(`useCallback` で包む)。
 */
export function useBulkRead<Row, Snapshot extends object>(
  onReset: () => void,
): BulkRead<Row, Snapshot> {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  const machineRef = useRef<BulkReadMachine<BulkReadResult<Row, Snapshot>>>(
    initialBulkRead(),
  )
  const [state, setState] = useState(machineRef.current.state)

  const apply = useCallback(
    (next: BulkReadMachine<BulkReadResult<Row, Snapshot>>) => {
      machineRef.current = next
      setState(next.state)
    },
    [],
  )

  const discard = useCallback(() => {
    apply(discardBulkRead(machineRef.current))
    onReset()
  }, [apply, onReset])

  // 接続先や Namespace が変わったら、それらに紐づく結果は意味を失うので捨てる。値を変える
  // 書込口(保存・解除・選択・保存値の復元・一覧の再取得に伴う選択の解除)が散らばっているため、
  // 書込口の側ではなく、値の同一性の変化をここ1箇所で受ける。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 値は使わず、変更をトリガーに使う
  useEffect(() => {
    discard()
  }, [connection, selected])

  const start = useCallback(
    (request: BulkReadRequest<Row, Snapshot>) => {
      if (connection === undefined || selected === undefined) return

      const started = startBulkRead(machineRef.current)
      apply(started)
      onReset()
      const { requestId } = started

      const settle = (
        settlement: BulkReadSettlement<BulkReadResult<Row, Snapshot>>,
      ) => apply(settleBulkRead(machineRef.current, requestId, settlement))
      const fail = (error: unknown) =>
        settle({ status: "error", message: errorMessage(error) })

      const adapter = createPlatformAdapter({
        endpoint: { kind: connection.kind, baseUrl: connection.host },
        token: connection.token,
      })

      adapter
        .listRepositories(selected)
        .then((listing) => {
          if (!isCurrentBulkRead(machineRef.current, requestId)) return

          const targets = readTargets(listing)
          if (targets.length === 0) {
            settle({ status: "empty" })
            return
          }

          runBulk(targets, (repository) => request.readRow(adapter, repository))
            .then((report) =>
              settle({
                status: "ready",
                value: { ...request.snapshot, report },
              }),
            )
            .catch(fail)
        })
        .catch(fail)
    },
    [connection, selected, apply, onReset],
  )

  return { state, start, discard }
}
