import type { BulkOutcome } from "@git-bulk-maestro/core"
import {
  describeTagPrecheck,
  isTagCreationTarget,
  repositoryPath,
} from "@git-bulk-maestro/core"
import Link from "next/link"
import {
  DATE_FORMAT_OPTIONS,
  DATETIME_FORMAT_OPTIONS,
  isDateFormat,
  isDateTimeFormat,
  type PreviousRunResultRow,
  type PreviousRunState,
  TAG_CREATE_OPERATION_LABEL,
  TAG_NAME_MODE_OPTIONS,
  type TagCreatePageState,
  type TagPreviewRow,
} from "./hooks/useTagCreatePage"
import styles from "./TagCreatePage.module.css"

export interface PresentationalTagCreatePageProps {
  state: TagCreatePageState
}

const PLACEHOLDERS = [
  { name: "{next-major}", description: "最新タグの major を +1" },
  { name: "{next-minor}", description: "最新タグの minor を +1" },
  { name: "{next-patch}", description: "最新タグの patch を +1" },
  { name: "{date}", description: "プレビュー作成時点の日付" },
  { name: "{datetime}", description: "プレビュー作成時点の日時" },
  { name: "{repo}", description: "リポジトリ名" },
  { name: "{namespace}", description: "Namespace のパス" },
] as const

const MODE_LABEL: Readonly<Record<"pattern" | "individual", string>> = {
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

function LatestTagCell({ tag }: { tag: TagPreviewRow["latestTag"] }) {
  if (tag === undefined) return <span>-</span>
  if (tag.webUrl === undefined) return <span>{tag.name}</span>
  return (
    <a
      className={styles.externalLink}
      href={tag.webUrl}
      target="_blank"
      rel="noreferrer"
    >
      {tag.name}
    </a>
  )
}

function NewTagCell({
  mode,
  row,
  individualValue,
  onChangeIndividualValue,
}: {
  mode: "pattern" | "individual"
  row: TagPreviewRow
  individualValue: string
  onChangeIndividualValue: (value: string) => void
}) {
  if (mode === "individual") {
    return (
      <input
        className={styles.individualInput}
        type="text"
        value={individualValue}
        onChange={(event) => onChangeIndividualValue(event.target.value)}
        placeholder="タグ名を入力"
        autoComplete="off"
        spellCheck={false}
      />
    )
  }
  return (
    <span className={styles.cellNewTag}>
      {row.newTagResolution.status === "resolved"
        ? row.newTagResolution.value
        : "-"}
    </span>
  )
}

function PreviewRow({
  outcome,
  mode,
  includeUnchanged,
  individualValue,
  onChangeIndividualValue,
}: {
  outcome: BulkOutcome<TagPreviewRow>
  mode: "pattern" | "individual"
  includeUnchanged: boolean
  individualValue: string
  onChangeIndividualValue: (value: string) => void
}) {
  const path = repositoryPath(outcome.repository)

  if (outcome.status === "rejected") {
    return (
      <tr className={styles.rowFailed}>
        <td className={styles.cellRepository}>{path}</td>
        <td>-</td>
        <td>-</td>
        <td className={styles.cellFailure} title={outcome.reason}>
          取得失敗: {outcome.reason}
        </td>
      </tr>
    )
  }

  const row = outcome.value
  const target = isTagCreationTarget(row.precheck, includeUnchanged)

  return (
    <tr>
      <td className={styles.cellRepository}>
        {path}
        {!row.hasTargetBranch && (
          <span
            className={styles.warningMark}
            title="対象ブランチが存在しません"
          >
            !
          </span>
        )}
      </td>
      <td>
        <LatestTagCell tag={row.latestTag} />
      </td>
      <td>
        <NewTagCell
          mode={mode}
          row={row}
          individualValue={individualValue}
          onChangeIndividualValue={onChangeIndividualValue}
        />
      </td>
      <td className={styles.cellStatus}>
        {describeTagPrecheck(row.precheck)}
        <TargetBadge target={target} />
      </td>
    </tr>
  )
}

function PreviewSummary({
  outcomes,
  includeUnchanged,
}: {
  outcomes: readonly BulkOutcome<TagPreviewRow>[]
  includeUnchanged: boolean
}) {
  let targetCount = 0
  let excludedCount = 0
  let failedCount = 0
  for (const outcome of outcomes) {
    if (outcome.status === "rejected") {
      failedCount += 1
      continue
    }
    if (isTagCreationTarget(outcome.value.precheck, includeUnchanged)) {
      targetCount += 1
    } else {
      excludedCount += 1
    }
  }

  return (
    <span className={styles.summary}>
      対象: {targetCount} 件 / 除外: {excludedCount} 件 / 取得失敗:{" "}
      {failedCount} 件
    </span>
  )
}

// 実行の進行状況と結果はこの画面には出さない。画面の隅に常駐する `ExecutionProgress` が
// 担当する(実行中に他の画面へ移動しても見え続ける必要があるため)。ここに置くのは
// 「何件を対象に実行するか」と、押せないときの理由だけ。
function PreviewSection({
  state,
}: {
  state: Extract<TagCreatePageState, { status: "ready" }>
}) {
  const { preview } = state

  switch (preview.status) {
    case "idle":
      return (
        <p className={styles.notice}>
          「プレビューを作成」を押すと、対象リポジトリと作られるタグ名の一覧を表示します。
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
                  <th>最新タグ</th>
                  <th>新しいタグ</th>
                  <th>状態</th>
                </tr>
              </thead>
              <tbody>
                {preview.report.outcomes.map((outcome) => (
                  <PreviewRow
                    key={repositoryPath(outcome.repository)}
                    outcome={outcome}
                    mode={state.mode}
                    includeUnchanged={state.includeUnchanged}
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
            <PreviewSummary
              outcomes={preview.report.outcomes}
              includeUnchanged={state.includeUnchanged}
            />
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
              タグを作成({state.targetCount} 件)
            </button>
          </div>
          {state.executeNotice !== undefined && (
            <p className={styles.notice}>{state.executeNotice}</p>
          )}
        </>
      )
  }
}

function TagCreateForm({
  state,
}: {
  state: Extract<TagCreatePageState, { status: "ready" }>
}) {
  return (
    <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
      <label className={styles.field} htmlFor="tag-create-ref">
        <span
          className={styles.label}
          title="このブランチの最新コミットにタグを付けます。ブランチがないリポジトリではタグは作成されません"
        >
          対象ブランチ
        </span>
        <input
          id="tag-create-ref"
          className={styles.input}
          type="text"
          value={state.ref}
          onChange={(event) => state.setRef(event.target.value)}
          placeholder="例: release/2026-07-02"
          autoComplete="off"
          spellCheck={false}
        />
      </label>

      <fieldset className={styles.field}>
        <legend className={styles.label}>タグ名の決め方</legend>
        <div className={styles.radioRow}>
          {TAG_NAME_MODE_OPTIONS.map((option) => (
            <label key={option} className={styles.radioOption}>
              <input
                type="radio"
                name="tag-name-mode"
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
          <label className={styles.field} htmlFor="tag-create-pattern">
            <span
              className={styles.label}
              title="{next-patch} は各リポジトリの最新タグから自動で採番、{date} は今日の日付に置き換わります"
            >
              タグ名パターン
            </span>
            <input
              id="tag-create-pattern"
              className={styles.input}
              type="text"
              value={state.pattern}
              onChange={(event) => state.setPattern(event.target.value)}
              placeholder="例: v{next-patch}"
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
            <label className={styles.field} htmlFor="tag-create-date-format">
              <span className={styles.label}>{"{date} の書式"}</span>
              <select
                id="tag-create-date-format"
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
              htmlFor="tag-create-datetime-format"
            >
              <span className={styles.label}>{"{datetime} の書式"}</span>
              <select
                id="tag-create-datetime-format"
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
          プレビューを作成すると、一覧の行ごとにタグ名の入力欄が表示されます。
        </p>
      )}

      <label className={styles.checkboxField}>
        <input
          type="checkbox"
          checked={state.includeUnchanged}
          onChange={(event) => state.setIncludeUnchanged(event.target.checked)}
        />
        <span title="前回タグ以降コミットがないリポジトリも一括で選択します。個別のチェックは後から変更できます">
          差分がないリポジトリも対象に含める
        </span>
      </label>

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

// `ExecutionProgress`(画面の隅)が閉じられた後も、直近の実行が「いつ・何件成功/失敗したか」を
// ここで確認できる(`docs/design-mock.md`「前回の実行」)。詳細行の開閉はネイティブの
// `<details>` に任せ、そのためだけの React state を持たない。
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

function TagCreateBody({ state }: { state: TagCreatePageState }) {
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
          <TagCreateForm state={state} />
          <PreviewSection state={state} />
          <PreviousRunPanel
            previousRun={state.previousRun}
            exportHistory={state.exportHistory}
          />
        </>
      )
  }
}

export function PresentationalTagCreatePage({
  state,
}: PresentationalTagCreatePageProps) {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>{TAG_CREATE_OPERATION_LABEL}</h1>
        <p className={styles.lead}>
          対象ブランチの最新コミットに軽量タグを作成する。プレビューで対象と名前を確かめてから
          実行し、進行状況と結果は画面の隅に出る(実行中も他の画面へ移動できる)。
        </p>
      </div>

      <TagCreateBody state={state} />
    </div>
  )
}
