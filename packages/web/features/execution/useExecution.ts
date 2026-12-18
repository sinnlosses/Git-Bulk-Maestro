"use client"

import {
  createPlatformAdapter,
  performWriteItem,
  type RepositoryRef,
  repositoryPath,
  runBulk,
} from "@git-conductor/core"
import { create } from "zustand"
import { queryClient } from "../../lib/queryClient"
import { BRANCH_LIST_KEY } from "../branchList"
import { type StoredConnection, useConnection } from "../connection"
import { REPOSITORY_EXTRAS_KEY } from "../repositoryExtras"
import { updateDefaultBranches } from "../repositorySelection"
import { type ConfirmationRequest, confirmationOf } from "./confirmation"
import type {
  ExecutionState,
  StartWriteRunRequest,
  StartWriteRunResult,
  WriteRun,
  WriteRunItem,
  WriteRunOutcome,
} from "./types"
import { useWriteRunHistory } from "./useWriteRunHistory"

export interface PendingConfirmation extends ConfirmationRequest {
  operationLabel: string
}

interface PendingRun {
  view: PendingConfirmation
  items: readonly WriteRunItem[]
  target: StoredConnection
  onStarted: (() => void) | undefined
}

interface ExecutionStore {
  state: ExecutionState
  /** 確認の待ちになっている実行。確認が要る操作の開始と、失敗分のみの再実行が積む。 */
  pending: PendingRun | undefined
  // 実行に使った接続。失敗分のみの再実行が同じ接続先に向かうよう保持する。`WriteRun` に
  // 持たせないのは、アクセストークンを実行の記録に混ぜないため。
  runConnection: StoredConnection | undefined
  runSeq: number
  /**
   * 書き込み操作を開始する。すでに別の書き込み操作が走っていれば開始せず `blocked` を返す。
   * 読み取り操作はここを通さない(同時実行の制限を受けない)。
   */
  startWriteRun: (request: StartWriteRunRequest) => StartWriteRunResult
  /** 直前の実行の失敗分だけをもう一度実行する。入力は保持したものを使い、作り直さない。 */
  retryFailed: () => StartWriteRunResult
  /** 終わった実行の表示を閉じる。走っている間は何もしない。 */
  dismiss: () => void
  confirmPending: () => StartWriteRunResult
  cancelPending: () => void
}

// デフォルトブランチの変更は、画面を離れていても一覧の値を変更後の名前にそろえる。
function reflectDefaultBranches(
  target: StoredConnection,
  outcomes: readonly WriteRunOutcome[],
) {
  const changed = new Map<string, string>()
  for (const outcome of outcomes) {
    if (
      outcome.status === "fulfilled" &&
      outcome.value.kind === "change-default-branch"
    ) {
      changed.set(
        repositoryPath(outcome.repository),
        outcome.value.value.current,
      )
    }
  }
  updateDefaultBranches(queryClient, target, changed)
}

// タグ作成と CI 実行が成功したリポジトリの最新タグと直近の CI を古い扱いにする。取得済みの
// 値は出したまま、画面が出ている間は裏で、出ていなければ次に開いたときに取り直す。
function invalidateRepositoryExtras(
  target: StoredConnection,
  outcomes: readonly WriteRunOutcome[],
) {
  const changed = new Set<string>()
  for (const outcome of outcomes) {
    if (
      outcome.status === "fulfilled" &&
      (outcome.value.kind === "create-tag" || outcome.value.kind === "run-ci")
    ) {
      changed.add(repositoryPath(outcome.repository))
    }
  }
  if (changed.size === 0) return
  void queryClient.invalidateQueries({
    queryKey: [REPOSITORY_EXTRAS_KEY, target],
    predicate: (query) => changed.has(String(query.queryKey[3])),
  })
}

// ブランチ作成が成功したリポジトリのブランチ一覧を古い扱いにする。
function invalidateBranchLists(
  target: StoredConnection,
  outcomes: readonly WriteRunOutcome[],
) {
  const changed = new Set<string>()
  for (const outcome of outcomes) {
    if (
      outcome.status === "fulfilled" &&
      outcome.value.kind === "create-branch"
    ) {
      changed.add(repositoryPath(outcome.repository))
    }
  }
  if (changed.size === 0) return
  void queryClient.invalidateQueries({
    queryKey: [BRANCH_LIST_KEY, target],
    predicate: (query) => changed.has(String(query.queryKey[3])),
  })
}

function finishRun(
  run: WriteRun,
  outcomes: readonly WriteRunOutcome[],
  target: StoredConnection,
) {
  const finishedRun: WriteRun = { ...run, outcomes }
  reflectDefaultBranches(target, outcomes)
  invalidateRepositoryExtras(target, outcomes)
  invalidateBranchLists(target, outcomes)
  useWriteRunHistory.getState().append(finishedRun)
  useExecution.setState((prev) =>
    prev.state.status === "running" && prev.state.run.id === run.id
      ? { state: { status: "finished", run: finishedRun } }
      : prev,
  )
}

function beginRun(
  operationLabel: string,
  items: readonly WriteRunItem[],
  target: StoredConnection | undefined,
  confirmed: boolean,
  onStarted: (() => void) | undefined,
): StartWriteRunResult {
  const current = useExecution.getState()
  if (current.state.status === "running") {
    return {
      status: "blocked",
      runningOperationLabel: current.state.run.operationLabel,
    }
  }
  if (items.length === 0) return { status: "no-targets" }
  if (target === undefined) return { status: "connection-required" }

  // 実行の開始と失敗分のみの再実行はどちらもここを通るので、確認はここ1か所で挟む。
  if (!confirmed) {
    const request = confirmationOf(items)
    if (request !== undefined) {
      useExecution.setState({
        pending: {
          view: { ...request, operationLabel },
          items,
          target,
          onStarted,
        },
      })
      return { status: "confirmation-required" }
    }
  }

  const runSeq = current.runSeq + 1
  const run: WriteRun = {
    id: `${Date.now()}-${runSeq}`,
    operationLabel,
    startedAt: new Date(),
    items,
    outcomes: [],
  }
  // `set` は同期で `get()` に反映されるので、同じタイミングで2回開始されても2回目は
  // 上の `running` を見て `blocked` になる(これが「同時に1つ」の鍵)。
  useExecution.setState({
    state: { status: "running", run },
    runConnection: target,
    runSeq,
  })

  const adapter = createPlatformAdapter({
    endpoint: { kind: target.kind, baseUrl: target.host },
    token: target.token,
  })

  // `runBulk()` はリポジトリしか渡してくれないので、1件ごとの入力を引くための対応表を作る。
  const itemByPath = new Map(
    items.map((item) => [repositoryPath(item.repository), item]),
  )
  const repositories: readonly RepositoryRef[] = items.map(
    (item) => item.repository,
  )

  // `onOutcome` で state に積むのと並行して、ここにも同じ結果を集める。`catch()` に
  // 来た時点(一括操作そのものが続けられなくなった場合)でも、届いた分を履歴に残すため。
  const collectedOutcomes: WriteRunOutcome[] = []

  // `concurrency` は既定のまま渡さない。制限しているのは「一括操作の実行」単位で、
  // 1件ずつの直列化ではない(`docs/requirements.md`「実行の共通仕様」)。
  runBulk(
    repositories,
    (repository) => {
      const item = itemByPath.get(repositoryPath(repository))
      if (item === undefined) {
        return Promise.reject(
          new Error(
            `実行する入力が見つかりません: ${repositoryPath(repository)}`,
          ),
        )
      }
      return performWriteItem(adapter, item.repository, item.input)
    },
    {
      onOutcome: (outcome) => {
        collectedOutcomes.push(outcome)
        useExecution.setState((prev) =>
          prev.state.status === "running" && prev.state.run.id === run.id
            ? {
                state: {
                  status: "running",
                  run: {
                    ...prev.state.run,
                    outcomes: [...prev.state.run.outcomes, outcome],
                  },
                },
              }
            : prev,
        )
      },
    },
  )
    // 結果の一覧は毎回同じ並びで見せたいので、終わった時点で入力順に差し替える。
    .then((report) => finishRun(run, report.outcomes, target))
    // `runBulk()` は1件ごとの失敗を `rejected` として記録するので、ここに来るのは
    // 一括操作そのものが続けられなくなった場合だけ。届いた分を結果にする。
    .catch(() => finishRun(run, collectedOutcomes, target))

  return { status: "started" }
}

export const useExecution = create<ExecutionStore>()((set, get) => ({
  state: { status: "idle" },
  pending: undefined,
  runConnection: undefined,
  runSeq: 0,
  startWriteRun: (request) =>
    beginRun(
      request.operationLabel,
      request.items,
      useConnection.getState().connection,
      false,
      request.onStarted,
    ),
  confirmPending: () => {
    const { pending } = get()
    if (pending === undefined) return { status: "no-targets" }
    set({ pending: undefined })
    const result = beginRun(
      pending.view.operationLabel,
      pending.items,
      pending.target,
      true,
      undefined,
    )
    if (result.status === "started") pending.onStarted?.()
    return result
  },
  cancelPending: () => set({ pending: undefined }),
  retryFailed: () => {
    const { state, runConnection } = get()
    if (state.status === "running") {
      return {
        status: "blocked",
        runningOperationLabel: state.run.operationLabel,
      }
    }
    if (state.status !== "finished") return { status: "no-targets" }

    const failedPaths = new Set(
      state.run.outcomes
        .filter((outcome) => outcome.status === "rejected")
        .map((outcome) => repositoryPath(outcome.repository)),
    )
    // 保持してある `items` をそのまま絞って渡す。タグ名・ブランチ名を作り直さないのはこのため
    // (`{datetime}` を再解決すると、1回目と違う名前のタグができてしまう)。
    const items = state.run.items.filter((item) =>
      failedPaths.has(repositoryPath(item.repository)),
    )

    return beginRun(
      state.run.operationLabel,
      items,
      runConnection ?? useConnection.getState().connection,
      false,
      undefined,
    )
  },
  dismiss: () => {
    if (get().state.status === "running") return
    set({ runConnection: undefined, state: { status: "idle" } })
  },
}))
