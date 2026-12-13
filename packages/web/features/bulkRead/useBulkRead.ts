"use client"

import {
  type BulkReport,
  ConnectionError,
  createPlatformAdapter,
  type PlatformAdapter,
  type RepositoryRef,
  repositoryPath,
  runBulk,
} from "@git-bulk-maestro/core"
import { useMutation } from "@tanstack/react-query"
import { useCallback, useEffect, useState } from "react"
import { useConnection } from "../connection"
import { useNamespace } from "../namespace"
import {
  describeSelectionChange,
  diffSelection,
  isPreviewStale,
  type SelectionDiff,
  useRepositorySelection,
} from "../repositorySelection"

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

/** 取得を始めるときに `mutate` へ渡す値。描画時の値をクロージャで読まないよう、すべてここに載せる。 */
interface BulkReadVariables<Row, Snapshot extends object> {
  targets: readonly RepositoryRef[]
  defaultBranches: ReadonlyMap<string, string>
  outside: readonly RepositoryRef[]
  selectedPaths: readonly string[]
  request: BulkReadRequest<Row, Snapshot>
  adapter: ReadAdapter
}

/** 1リポジトリぶんを読むときに渡すアダプタ。 */
export type ReadAdapter = PlatformAdapter

/**
 * 取得が終わったときの中身。始めた時点の入力の控え(`Snapshot`)と、リポジトリごとの結果、
 * 始めた時点の選択(読んだリポジトリと、選択していなかったリポジトリ)。
 */
export type BulkReadResult<Row, Snapshot extends object> = Snapshot & {
  report: BulkReport<Row>
  /** 取得を始めた時点で選択していたリポジトリのパス。選択の変更の判定に使う。 */
  selectedPaths: readonly string[]
  /** 取得を始めた時点で選択していなかったリポジトリ(プレビューの「選択外」)。 */
  outside: readonly RepositoryRef[]
}

export interface BulkReadRequest<Row, Snapshot extends object> {
  /** 結果と一緒に持つ、取得を始めた時点の入力の控え。 */
  snapshot: Snapshot
  /** 1リポジトリぶんを読む。失敗はそのリポジトリの取得失敗として結果に残る。 */
  readRow: (
    adapter: ReadAdapter,
    repository: RepositoryRef,
    defaultBranch: string,
  ) => Promise<Row>
}

/** 選択まわりの状態。取得の対象は、選択したリポジトリだけ。 */
export interface BulkReadSelection {
  selectedCount: number
  /** リポジトリの一覧の並び。プレビューへ未取得の行を差し込む位置に使う。 */
  listOrder: readonly string[]
  /** 取得を始められない理由。始められるなら `undefined`。 */
  blockedReason: string | undefined
  /** 結果が出たあとに選択が変わっていれば、その内容。変わっていなければ `undefined`。 */
  change: SelectionDiff | undefined
  /** 選択が変わったときの帯の文(変更の内容つき)。変わっていなければ `undefined`。 */
  changeNotice: string | undefined
  /**
   * プレビューの末尾に出す選択外。取得を始めた時点で選択していなかったもののうち、その後に
   * 選択へ加えたもの(`change.added`)は含めない。
   */
  outside: readonly RepositoryRef[]
}

export interface BulkRead<Row, Snapshot extends object> {
  state: BulkReadState<BulkReadResult<Row, Snapshot>>
  selection: BulkReadSelection
  /** 接続・Namespace・一覧・選択が揃っていなければ何もしない。 */
  start: (request: BulkReadRequest<Row, Snapshot>) => void
  discard: () => void
}

function errorMessage(error: unknown): string {
  return error instanceof ConnectionError ? error.message : String(error)
}

const EMPTY_SELECTION_REASON =
  "リポジトリが1件も選択されていません。対象リポジトリのパネル(狭い幅では「選択を変更」)から選択してください。"
const LIST_NOT_READY_REASON = "リポジトリの一覧を取得しています。"

/**
 * 選択中の Namespace の、選択したリポジトリごとに結果を集める読み取りの土台。
 *
 * 一覧は共有のもの(`features/repositorySelection`)を使い、ここでは取り直さない。反映するのは
 * 最後に始めた取得の応答だけ(`useMutation` が持つ)で、接続か Namespace が変わったときの破棄を
 * ここで持つ。`onReset` は取得を始めたときと
 * 破棄したときに呼ばれる(結果に紐づく使う側の状態を一緒に捨てるため)。同じ関数を渡し続ける
 * こと(`useCallback` で包む)。
 */
export function useBulkRead<Row, Snapshot extends object>(
  onReset: () => void,
): BulkRead<Row, Snapshot> {
  const { connection } = useConnection()
  const { selected } = useNamespace()
  const { list, selectedPaths, paths: listOrder } = useRepositorySelection()

  const [startedEmpty, setStartedEmpty] = useState(false)
  const { mutate, reset, status, data, error } = useMutation({
    mutationFn: async ({
      targets,
      defaultBranches,
      outside,
      selectedPaths,
      request,
      adapter,
    }: BulkReadVariables<Row, Snapshot>): Promise<
      BulkReadResult<Row, Snapshot>
    > => {
      const report = await runBulk(targets, async (repository) => {
        const defaultBranch = defaultBranches.get(repositoryPath(repository))
        if (defaultBranch === undefined) {
          throw new Error(
            `デフォルトブランチを取得できません: ${repositoryPath(repository)}`,
          )
        }
        return request.readRow(adapter, repository, defaultBranch)
      })
      return { ...request.snapshot, report, selectedPaths, outside }
    },
  })

  const state: BulkReadState<BulkReadResult<Row, Snapshot>> =
    status === "pending"
      ? { status: "loading" }
      : status === "error"
        ? { status: "error", message: errorMessage(error) }
        : status === "success"
          ? { status: "ready", ...data }
          : startedEmpty
            ? { status: "empty" }
            : { status: "idle" }

  const discard = useCallback(() => {
    reset()
    setStartedEmpty(false)
    onReset()
  }, [reset, onReset])

  // 接続先や Namespace が変わったら、それらに紐づく結果は意味を失うので捨てる。値を変える
  // 書込口(保存・解除・選択・保存値の復元・一覧の再取得に伴う選択の解除)が散らばっているため、
  // 書込口の側ではなく、値の同一性の変化をここ1箇所で受ける。
  // biome-ignore lint/correctness/useExhaustiveDependencies: 値は使わず、変更をトリガーに使う
  useEffect(() => {
    discard()
  }, [connection, selected])

  const blockedReason =
    list.status !== "ready"
      ? LIST_NOT_READY_REASON
      : selectedPaths.length === 0
        ? EMPTY_SELECTION_REASON
        : undefined

  const start = useCallback(
    (request: BulkReadRequest<Row, Snapshot>) => {
      if (connection === undefined || selected === undefined) return
      if (list.status !== "ready" || selectedPaths.length === 0) return

      const selectedSet = new Set(selectedPaths)
      const targets: RepositoryRef[] = []
      const defaultBranches = new Map<string, string>()
      const outside: RepositoryRef[] = []
      for (const outcome of list.report.outcomes) {
        if (!selectedSet.has(repositoryPath(outcome.repository))) {
          outside.push(outcome.repository)
        } else if (outcome.status === "fulfilled") {
          // 一覧の取得に失敗した行は読まない(リポジトリ参照だけを返す軽量な一覧関数が
          // `core` に無いため、`listRepositories()` の成功した行を使う)。
          targets.push(outcome.repository)
          defaultBranches.set(
            repositoryPath(outcome.repository),
            outcome.value.defaultBranch,
          )
        }
      }

      onReset()

      // 0件のときは mutate せず empty を返す(mutation を挟むと loading が1回描画されるため)。
      if (targets.length === 0) {
        reset()
        setStartedEmpty(true)
        return
      }

      setStartedEmpty(false)
      mutate({
        targets,
        defaultBranches,
        outside,
        selectedPaths: [...selectedPaths],
        request,
        adapter: createPlatformAdapter({
          endpoint: { kind: connection.kind, baseUrl: connection.host },
          token: connection.token,
        }),
      })
    },
    [connection, selected, list, selectedPaths, mutate, reset, onReset],
  )

  const diff =
    state.status === "ready"
      ? diffSelection(state.selectedPaths, selectedPaths)
      : undefined
  const change = diff !== undefined && isPreviewStale(diff) ? diff : undefined
  const outside =
    state.status === "ready"
      ? state.outside.filter(
          (repository) =>
            !(change?.added ?? []).includes(repositoryPath(repository)),
        )
      : []

  return {
    state,
    selection: {
      selectedCount: selectedPaths.length,
      listOrder,
      blockedReason,
      change,
      outside,
      changeNotice:
        change === undefined
          ? undefined
          : `選択が変わりました(${describeSelectionChange(change)})。プレビューを作り直すまで実行できません。`,
    },
    start,
    discard,
  }
}
