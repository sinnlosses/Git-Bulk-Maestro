"use client"

import {
  createPlatformAdapter,
  performWriteItem,
  type RepositoryRef,
  repositoryPath,
  runBulk,
} from "@git-bulk-maestro/core"
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import { type StoredConnection, useConnection } from "../connection"
import { type ConfirmationRequest, confirmationOf } from "./confirmation"
import { appendWriteRunHistory } from "./historyStorage"
import type {
  ExecutionState,
  StartWriteRunRequest,
  StartWriteRunResult,
  WriteRun,
  WriteRunItem,
  WriteRunOutcome,
} from "./types"

interface ExecutionContextValue {
  state: ExecutionState
  /**
   * 書き込み操作を開始する。すでに別の書き込み操作が走っていれば開始せず `blocked` を返す。
   * 読み取り操作はここを通さない(同時実行の制限を受けない)。
   */
  startWriteRun: (request: StartWriteRunRequest) => StartWriteRunResult
  /** 直前の実行の失敗分だけをもう一度実行する。入力は保持したものを使い、作り直さない。 */
  retryFailed: () => StartWriteRunResult
  /** 終わった実行の表示を閉じる。走っている間は何もしない。 */
  dismiss: () => void
  /** 確認の待ちになっている実行。確認が要る操作の開始と、失敗分のみの再実行が積む。 */
  confirmation: PendingConfirmation | undefined
  confirmPending: () => StartWriteRunResult
  cancelPending: () => void
}

export interface PendingConfirmation extends ConfirmationRequest {
  operationLabel: string
}

interface PendingRun {
  view: PendingConfirmation
  items: readonly WriteRunItem[]
  target: StoredConnection
  onStarted: (() => void) | undefined
}

const ExecutionContext = createContext<ExecutionContextValue | undefined>(
  undefined,
)

export function ExecutionProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection()
  const [state, setState] = useState<ExecutionState>({ status: "idle" })
  const [pending, setPending] = useState<PendingRun | undefined>(undefined)

  // 走っている書き込み操作の名前。`undefined` なら走っていない。これが「同時に1つ」の鍵で、
  // `state` では判定しない(`useState` の値は再描画まで古いままなので、同じタイミングで
  // 2回開始されると両方が「走っていない」を見てしまう)。
  const runningLabelRef = useRef<string | undefined>(undefined)
  const runSeqRef = useRef(0)
  // 実行に使った接続。失敗分のみの再実行が同じ接続先に向かうよう保持する。`WriteRun` に
  // 持たせないのは、アクセストークンを実行の記録に混ぜないため。
  const runConnectionRef = useRef<StoredConnection | undefined>(undefined)

  const beginRun = useCallback(
    (
      operationLabel: string,
      items: readonly WriteRunItem[],
      target: StoredConnection | undefined,
      confirmed: boolean,
      onStarted: (() => void) | undefined,
    ): StartWriteRunResult => {
      const running = runningLabelRef.current
      if (running !== undefined) {
        return { status: "blocked", runningOperationLabel: running }
      }
      if (items.length === 0) return { status: "no-targets" }
      if (target === undefined) return { status: "connection-required" }

      // 実行の開始と失敗分のみの再実行はどちらもここを通るので、確認はここ1か所で挟む。
      if (!confirmed) {
        const request = confirmationOf(items)
        if (request !== undefined) {
          setPending({
            view: { ...request, operationLabel },
            items,
            target,
            onStarted,
          })
          return { status: "confirmation-required" }
        }
      }

      runningLabelRef.current = operationLabel
      runConnectionRef.current = target
      runSeqRef.current += 1

      const run: WriteRun = {
        id: `${Date.now()}-${runSeqRef.current}`,
        operationLabel,
        startedAt: new Date(),
        items,
        outcomes: [],
      }
      setState({ status: "running", run })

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

      const finish = () => {
        runningLabelRef.current = undefined
      }

      // `onOutcome` で state に積むのと並行して、ここにも同じ結果を集める。`catch()` に
      // 来た時点(一括操作そのものが続けられなくなった場合)でも、届いた分を履歴に残すため
      // (state の更新関数の中で履歴への書き込みという副作用を起こしたくない)。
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
            setState((prev) =>
              prev.status === "running" && prev.run.id === run.id
                ? {
                    status: "running",
                    run: {
                      ...prev.run,
                      outcomes: [...prev.run.outcomes, outcome],
                    },
                  }
                : prev,
            )
          },
        },
      )
        .then((report) => {
          finish()
          // 結果の一覧は毎回同じ並びで見せたいので、終わった時点で入力順に差し替える。
          const finishedRun: WriteRun = { ...run, outcomes: report.outcomes }
          appendWriteRunHistory(finishedRun)
          setState((prev) =>
            prev.status === "running" && prev.run.id === run.id
              ? { status: "finished", run: finishedRun }
              : prev,
          )
        })
        .catch(() => {
          // `runBulk()` は1件ごとの失敗を `rejected` として記録するので、ここに来るのは
          // 一括操作そのものが続けられなくなった場合だけ。鍵を開けて、届いた分を結果にする。
          finish()
          const finishedRun: WriteRun = { ...run, outcomes: collectedOutcomes }
          appendWriteRunHistory(finishedRun)
          setState((prev) =>
            prev.status === "running" && prev.run.id === run.id
              ? { status: "finished", run: finishedRun }
              : prev,
          )
        })

      return { status: "started" }
    },
    [],
  )

  const startWriteRun = useCallback(
    (request: StartWriteRunRequest): StartWriteRunResult =>
      beginRun(
        request.operationLabel,
        request.items,
        connection,
        false,
        request.onStarted,
      ),
    [beginRun, connection],
  )

  const confirmPending = useCallback((): StartWriteRunResult => {
    if (pending === undefined) return { status: "no-targets" }
    setPending(undefined)
    const result = beginRun(
      pending.view.operationLabel,
      pending.items,
      pending.target,
      true,
      undefined,
    )
    if (result.status === "started") pending.onStarted?.()
    return result
  }, [beginRun, pending])

  const cancelPending = useCallback(() => {
    setPending(undefined)
  }, [])

  const retryFailed = useCallback((): StartWriteRunResult => {
    const running = runningLabelRef.current
    if (running !== undefined) {
      return { status: "blocked", runningOperationLabel: running }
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
      runConnectionRef.current ?? connection,
      false,
      undefined,
    )
  }, [beginRun, connection, state])

  const dismiss = useCallback(() => {
    if (runningLabelRef.current !== undefined) return
    runConnectionRef.current = undefined
    setState({ status: "idle" })
  }, [])

  // 実行中にタブを閉じる・再読み込みすると、実行は途中で切れ、途中経過をどこにも残していない
  // ので復元できない。離脱前に確認を出すのが唯一の止め方なので、走っている間だけ登録する
  // (併せて進捗の表示にも復元できない旨を出している)。
  useEffect(() => {
    if (state.status !== "running") return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [state.status])

  return (
    <ExecutionContext.Provider
      value={{
        state,
        startWriteRun,
        retryFailed,
        dismiss,
        confirmation: pending?.view,
        confirmPending,
        cancelPending,
      }}
    >
      {children}
    </ExecutionContext.Provider>
  )
}

export function useExecution(): ExecutionContextValue {
  const value = useContext(ExecutionContext)
  if (value === undefined) {
    throw new Error("useExecution は ExecutionProvider の内側で呼ぶこと")
  }
  return value
}
