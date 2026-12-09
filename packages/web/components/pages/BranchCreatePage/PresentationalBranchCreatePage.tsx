import type { BranchPreviewRow, BulkOutcome } from "@git-bulk-maestro/core"
import {
  describeBranchPrecheck,
  isBranchCreationTarget,
  repositoryPath,
} from "@git-bulk-maestro/core"
import Link from "next/link"
import styles from "./BranchCreatePage.module.css"
import {
  BRANCH_CREATE_OPERATION_LABEL,
  BRANCH_NAME_MODE_OPTIONS,
  type BranchCreatePageState,
  type BranchNameMode,
  DATE_FORMAT_OPTIONS,
  DATETIME_FORMAT_OPTIONS,
  isDateFormat,
  isDateTimeFormat,
  type PreviousRunResultRow,
  type PreviousRunState,
} from "./hooks/useBranchCreatePage"

export interface PresentationalBranchCreatePageProps {
  state: BranchCreatePageState
}

type ReadyState = Extract<BranchCreatePageState, { status: "ready" }>

const PLACEHOLDERS = [
  { name: "{date}", description: "プレビュー作成時点の日付" },
  { name: "{datetime}", description: "プレビュー作成時点の日時" },
  { name: "{repo}", description: "リポジトリ名" },
  { name: "{namespace}", description: "Namespace のパス" },
] as const

const MODE_LABEL: Readonly<Record<BranchNameMode, string>> = {
  pattern: "パターン",
  individual: "個別入力",
}

function TargetBadge({ target }: { target: boolean }) {
  return (
    <span
      className={styles.targetBadge}
      data-variant={target ? "target" : "excluded"}
    >
      {target ? "対象" : "対象外"}
    </span>
  )
}

function PreviewRow({
  outcome,
  mode,
  individualValue,
  onChangeIndividualValue,
}: {
  outcome: BulkOutcome<BranchPreviewRow>
  mode: BranchNameMode
  individualValue: string
  onChangeIndividualValue: (value: string) => void
}) {
  const path = repositoryPath(outcome.repository)

  if (outcome.status === "rejected") {
    return (
      <tr className={styles.rowFailed}>
        <td className={styles.cellRepository}>{path}</td>
        <td>-</td>
        <td className={styles.cellFailure} title={outcome.reason}>
          取得失敗: {outcome.reason}
        </td>
      </tr>
    )
  }

  const row = outcome.value
  return (
    <tr>
      <td className={styles.cellRepository}>{path}</td>
      <td>
        {mode === "individual" ? (
          <input
            className={styles.individualInput}
            type="text"
            value={individualValue}
            onChange={(event) => onChangeIndividualValue(event.target.value)}
            placeholder="ブランチ名を入力"
            autoComplete="off"
            spellCheck={false}
          />
        ) : (
          <span className={styles.cellNewName}>
            {row.newBranchResolution.status === "resolved"
              ? row.newBranchResolution.value
              : "-"}
          </span>
        )}
      </td>
      <td className={styles.cellStatus}>
        {describeBranchPrecheck(row.precheck)}
        <TargetBadge target={isBranchCreationTarget(row.precheck)} />
      </td>
    </tr>
  )
}

function PreviewSummary({
  outcomes,
}: {
  outcomes: readonly BulkOutcome<BranchPreviewRow>[]
}) {
  let targetCount = 0
  let excludedCount = 0
  let failedCount = 0
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") failedCount += 1
    else if (isBranchCreationTarget(outcome.value.precheck)) targetCount += 1
    else excludedCount += 1
  }

  return (
    <span className={styles.summary}>
      対象: {targetCount} 件 / 除外: {excludedCount} 件 / 取得失敗:{" "}
      {failedCount} 件
    </span>
  )
}

// 実行の進行状況と結果は画面の隅に常駐する `ExecutionProgress` が担当する。
function PreviewSection({ state }: { state: ReadyState }) {
  const { preview } = state

  switch (preview.status) {
    case "idle":
      return (
        <p className={styles.notice}>
          「プレビューを作成」を押すと、対象リポジトリと作られるブランチ名の一覧を表示します。
        </p>
      )
    case "loading":
      return <p className={styles.notice}>取得中…</p>
    case "error":
      return (
        <div className={styles.panel} data-variant="failure">
          <span className={styles.panelTitle}>
            プレビューの取得に失敗しました
          </span>
          <p className={styles.panelMessage}>{preview.message}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={state.buildPreview}
          >
            ↻ 再試行
          </button>
        </div>
      )
    case "empty":
      return <p className={styles.notice}>リポジトリがありません。</p>
    case "ready":
      return (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>リポジトリ</th>
                  <th>作成されるブランチ</th>
                  <th>事前チェック</th>
                </tr>
              </thead>
              <tbody>
                {preview.report.outcomes.map((outcome) => (
                  <PreviewRow
                    key={repositoryPath(outcome.repository)}
                    outcome={outcome}
                    mode={state.mode}
                    individualValue={
                      state.individualNames[
                        repositoryPath(outcome.repository)
                      ] ?? ""
                    }
                    onChangeIndividualValue={(value) =>
                      state.setIndividualName(outcome.repository, value)
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.toolbar}>
            <PreviewSummary outcomes={preview.report.outcomes} />
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={state.buildPreview}
            >
              ↻ プレビューを作り直す
            </button>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={state.execute}
              disabled={!state.canExecute}
            >
              ブランチを作成({state.targetCount} 件)
            </button>
          </div>
          {state.executeNotice !== undefined && (
            <p className={styles.notice}>{state.executeNotice}</p>
          )}
        </>
      )
  }
}

function BranchCreateForm({ state }: { state: ReadyState }) {
  return (
    <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
      <label className={styles.field} htmlFor="branch-create-source">
        <span
          className={styles.label}
          title="このブランチの最新コミットから新しいブランチを作ります。元ブランチがないリポジトリでは作成されません"
        >
          元ブランチ
        </span>
        <input
          id="branch-create-source"
          className={styles.input}
          type="text"
          value={state.source}
          onChange={(event) => state.setSource(event.target.value)}
          placeholder="例: main"
          autoComplete="off"
          spellCheck={false}
        />
      </label>

      <fieldset className={styles.field}>
        <legend className={styles.label}>ブランチ名の決め方</legend>
        <div className={styles.radioRow}>
          {BRANCH_NAME_MODE_OPTIONS.map((option) => (
            <label key={option} className={styles.radioOption}>
              <input
                type="radio"
                name="branch-name-mode"
                value={option}
                checked={state.mode === option}
                onChange={() => state.setMode(option)}
              />
              {MODE_LABEL[option]}
            </label>
          ))}
        </div>
      </fieldset>

      {state.mode === "pattern" ? (
        <>
          <label className={styles.field} htmlFor="branch-create-pattern">
            <span className={styles.label}>ブランチ名パターン</span>
            <input
              id="branch-create-pattern"
              className={styles.input}
              type="text"
              value={state.pattern}
              onChange={(event) => state.setPattern(event.target.value)}
              placeholder="例: release/{date}"
              autoComplete="off"
              spellCheck={false}
            />
          </label>

          <div className={styles.placeholderPanel}>
            <span className={styles.placeholderPanelLabel}>
              使えるプレースホルダ
            </span>
            <ul className={styles.placeholderList}>
              {PLACEHOLDERS.map((placeholder) => (
                <li key={placeholder.name}>
                  <code>{placeholder.name}</code> — {placeholder.description}
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.formatRow}>
            <label className={styles.field} htmlFor="branch-create-date-format">
              <span className={styles.label}>{"{date} の書式"}</span>
              <select
                id="branch-create-date-format"
                className={styles.select}
                value={state.dateFormat}
                onChange={(event) => {
                  const { value } = event.target
                  if (isDateFormat(value)) state.setDateFormat(value)
                }}
              >
                {DATE_FORMAT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <label
              className={styles.field}
              htmlFor="branch-create-datetime-format"
            >
              <span className={styles.label}>{"{datetime} の書式"}</span>
              <select
                id="branch-create-datetime-format"
                className={styles.select}
                value={state.datetimeFormat}
                onChange={(event) => {
                  const { value } = event.target
                  if (isDateTimeFormat(value)) state.setDatetimeFormat(value)
                }}
              >
                {DATETIME_FORMAT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      ) : (
        <p className={styles.notice}>
          プレビューを作成すると、一覧の行ごとにブランチ名の入力欄が表示されます。
        </p>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryButton}
          onClick={state.buildPreview}
          disabled={!state.canBuildPreview}
        >
          {state.preview.status === "loading" ? "取得中…" : "プレビューを作成"}
        </button>
      </div>
    </form>
  )
}

function PreviousRunResultItem({ row }: { row: PreviousRunResultRow }) {
  return (
    <li
      className={styles.previousRunRow}
      data-variant={row.succeeded ? "ok" : "failed"}
    >
      <span className={styles.previousRunRowPath}>{row.repository}</span>
      {row.succeeded ? (
        <span className={styles.previousRunRowDetail}>
          {row.artifactUrl === undefined ? (
            row.artifactName
          ) : (
            <a
              className={styles.externalLink}
              href={row.artifactUrl}
              target="_blank"
              rel="noreferrer"
            >
              {row.artifactName}
            </a>
          )}
        </span>
      ) : (
        <span className={styles.previousRunRowDetail} title={row.reason}>
          {row.reason}
        </span>
      )}
    </li>
  )
}

function PreviousRunPanel({
  previousRun,
  exportHistory,
}: {
  previousRun: PreviousRunState
  exportHistory: () => void
}) {
  return (
    <div className={styles.previousRunPanel}>
      {previousRun.status === "available" ? (
        <>
          <div className={styles.previousRunHead}>
            <span className={styles.previousRunTitle}>前回の実行</span>
            <span className={styles.previousRunWhen}>
              {previousRun.startedAt.toLocaleString()}
            </span>
          </div>
          <p className={styles.summary}>
            対象 {previousRun.targetCount} 件 / 成功{" "}
            {previousRun.succeededCount} 件 / 失敗 {previousRun.failedCount} 件
          </p>
          <details>
            <summary className={styles.previousRunToggle}>
              リポジトリごとの結果を見る
            </summary>
            <ul className={styles.previousRunRows}>
              {previousRun.rows.map((row) => (
                <PreviousRunResultItem key={row.repository} row={row} />
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p className={styles.notice}>
          直近30日以内にこの画面で実行した記録はありません。
        </p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={exportHistory}
        >
          実行履歴を JSON で書き出す
        </button>
      </div>
    </div>
  )
}

function BranchCreateBody({ state }: { state: BranchCreatePageState }) {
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
    case "ready":
      return (
        <>
          <div className={styles.toolbar}>
            <span className={styles.namespaceLabel}>
              {state.namespace.label}
            </span>
          </div>
          <BranchCreateForm state={state} />
          <PreviewSection state={state} />
          <PreviousRunPanel
            previousRun={state.previousRun}
            exportHistory={state.exportHistory}
          />
        </>
      )
  }
}

export function PresentationalBranchCreatePage({
  state,
}: PresentationalBranchCreatePageProps) {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>{BRANCH_CREATE_OPERATION_LABEL}</h1>
        <p className={styles.lead}>
          元ブランチの最新コミットから、選択中の Namespace
          のリポジトリにブランチを一括で作成する。プレビューで対象と名前を確かめてから
          実行し、進行状況とリポジトリごとの結果は画面の隅に出る(実行中も他の画面へ移動できる)。
        </p>
      </div>

      <BranchCreateBody state={state} />
    </div>
  )
}
