import {
  type BulkOutcome,
  changeRequestLabel,
  type RepositorySummary,
  repositoryPath,
} from "@git-bulk-maestro/core"
import Link from "next/link"
import styles from "./DashboardPage.module.css"
import type { DashboardPageState } from "./hooks/useDashboardPage"

export interface PresentationalDashboardPageProps {
  state: DashboardPageState
}

function RepositoryRow({
  outcome,
}: {
  outcome: BulkOutcome<RepositorySummary>
}) {
  const path = repositoryPath(outcome.repository)

  if (outcome.status === "fulfilled") {
    return (
      <tr>
        <td className={styles.cellRepository}>{path}</td>
        <td className={styles.cellBranch}>{outcome.value.defaultBranch}</td>
        <td className={styles.cellCount}>
          {outcome.value.openChangeRequestCount}
        </td>
      </tr>
    )
  }

  return (
    <tr className={styles.rowFailed}>
      <td className={styles.cellRepository}>{path}</td>
      <td className={styles.cellBranch}>-</td>
      <td className={styles.cellFailure} title={outcome.reason}>
        取得失敗: {outcome.reason}
      </td>
    </tr>
  )
}

// 状態ごとの本体を描き分ける。`DashboardPageState` の判別共用体を過不足なく
// 網羅することで、状態が増えたときに型エラーで気づけるようにする。
function DashboardBody({ state }: { state: DashboardPageState }) {
  switch (state.status) {
    case "connection-required":
      return (
        <p className={styles.notice}>
          接続設定がありません。
          <Link href="/connection" className={styles.noticeLink}>
            接続設定
          </Link>
          から設定してください。
        </p>
      )
    case "namespace-required":
      return (
        <p className={styles.notice}>
          対象の Namespace
          が未選択です。画面上部のヘッダーから選択してください。
        </p>
      )
    case "loading":
      return (
        <div className={styles.toolbar}>
          <span className={styles.namespaceLabel}>{state.namespace.label}</span>
          <span className={styles.notice}>取得中…</span>
        </div>
      )
    case "error":
      return (
        <div className={styles.panel} data-variant="failure">
          <span className={styles.namespaceLabel}>{state.namespace.label}</span>
          <span className={styles.panelTitle}>
            リポジトリ一覧の取得に失敗しました
          </span>
          <p className={styles.panelMessage}>{state.message}</p>
          <button
            type="button"
            className={styles.retryButton}
            onClick={state.onRetry}
          >
            ↻ 再試行
          </button>
        </div>
      )
    case "empty":
      return (
        <div className={styles.toolbar}>
          <span className={styles.namespaceLabel}>{state.namespace.label}</span>
          <button
            type="button"
            className={styles.resyncButton}
            onClick={state.onResync}
          >
            ↻ 再同期
          </button>
          <span className={styles.notice}>リポジトリがありません。</span>
        </div>
      )
    case "ready":
      return (
        <>
          <div className={styles.toolbar}>
            <span className={styles.namespaceLabel}>
              {state.namespace.label}
            </span>
            <button
              type="button"
              className={styles.resyncButton}
              onClick={state.onResync}
            >
              ↻ 再同期
            </button>
            <span className={styles.summary}>
              成功: {state.report.succeeded} 件 / 失敗: {state.report.failed} 件
            </span>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>リポジトリ</th>
                  <th>デフォルトブランチ</th>
                  <th>未対応の{changeRequestLabel(state.kind)}</th>
                </tr>
              </thead>
              <tbody>
                {state.report.outcomes.map((outcome) => (
                  <RepositoryRow
                    key={repositoryPath(outcome.repository)}
                    outcome={outcome}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )
  }
}

export function PresentationalDashboardPage({
  state,
}: PresentationalDashboardPageProps) {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>ダッシュボード</h1>
        <p className={styles.lead}>
          選択中 Namespace
          のリポジトリを一覧する。ページングとキャッシュは持たず、
          再同期のたびに全件を取得し直す。
        </p>
      </div>

      <DashboardBody state={state} />
    </div>
  )
}
