import styles from "./ExecutionProgress.module.css"
import type {
  ExecutionProgressState,
  ExecutionResultRow,
} from "./hooks/useExecutionProgress"

export interface PresentationalExecutionProgressProps {
  state: ExecutionProgressState
}

function ResultRow({ row }: { row: ExecutionResultRow }) {
  return (
    <li className={styles.row} data-variant={row.succeeded ? "ok" : "failed"}>
      <span className={styles.rowPath}>{row.path}</span>
      {row.succeeded ? (
        <span className={styles.rowDetail}>
          {row.artifactUrl === undefined ? (
            row.artifactName
          ) : (
            <a
              className={styles.rowLink}
              href={row.artifactUrl}
              target="_blank"
              rel="noreferrer"
            >
              {row.artifactName}
            </a>
          )}
        </span>
      ) : (
        <span className={styles.rowDetail} title={row.reason}>
          {row.reason}
        </span>
      )}
    </li>
  )
}

function RunningPanel({
  state,
}: {
  state: Extract<ExecutionProgressState, { status: "running" }>
}) {
  const percent =
    state.total === 0 ? 0 : Math.round((state.completed / state.total) * 100)

  return (
    <>
      <div className={styles.head}>
        <span className={styles.title}>{state.operationLabel} を実行中</span>
        <span className={styles.count}>
          {state.completed} / {state.total} 件
        </span>
      </div>
      <div className={styles.bar}>
        <div className={styles.barFill} style={{ width: `${percent}%` }} />
      </div>
      {state.failed > 0 && (
        <p className={styles.message}>失敗 {state.failed} 件(実行は続行中)</p>
      )}
      <p className={styles.message}>
        他の画面へ移動しても実行は続きます。タブを閉じる・再読み込みすると実行は中断され、
        途中経過は復元できません。
      </p>
    </>
  )
}

function FinishedPanel({
  state,
}: {
  state: Extract<ExecutionProgressState, { status: "finished" }>
}) {
  return (
    <>
      <div className={styles.head}>
        <span className={styles.title}>{state.operationLabel} が完了</span>
        <button
          type="button"
          className={styles.closeButton}
          onClick={state.dismiss}
          aria-label="実行結果を閉じる"
        >
          ✕
        </button>
      </div>
      <p className={styles.summary}>
        成功 {state.succeeded} 件 / 失敗 {state.failed} 件
      </p>
      <ul className={styles.rows}>
        {state.rows.map((row) => (
          <ResultRow key={row.path} row={row} />
        ))}
      </ul>
      {state.notice !== undefined && (
        <p className={styles.message}>{state.notice}</p>
      )}
      {state.canRetryFailed && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.retryButton}
            onClick={state.retryFailed}
          >
            ↻ 失敗分のみ再実行({state.failed} 件)
          </button>
        </div>
      )}
    </>
  )
}

export function PresentationalExecutionProgress({
  state,
}: PresentationalExecutionProgressProps) {
  if (state.status === "hidden") return null

  return (
    <section
      className={styles.panel}
      aria-label="実行の進行状況"
      aria-live="polite"
    >
      {state.status === "running" ? (
        <RunningPanel state={state} />
      ) : (
        <FinishedPanel state={state} />
      )}
    </section>
  )
}
