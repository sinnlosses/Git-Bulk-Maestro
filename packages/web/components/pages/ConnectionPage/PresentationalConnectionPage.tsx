import {
  type ConnectionFailureKind,
  hostExample,
  type PlatformKind,
  platformLabel,
  requiredScopes,
} from "@git-bulk-maestro/core"
import styles from "./ConnectionPage.module.css"
import {
  PLATFORM_OPTIONS,
  type useConnectionPage,
} from "./hooks/useConnectionPage"

export interface PresentationalConnectionPageProps
  extends ReturnType<typeof useConnectionPage> {}

// プラットフォームごとに違う中身(ホストの例・必要スコープ)は core から引く。種別が未選択の
// あいだだけは画面の状態なので、ここで既定の見せ方を決める。
function hostPlaceholder(kind: PlatformKind | undefined): string {
  return kind === undefined ? "https://…" : hostExample(kind)
}

function requiredScopeNotes(kind: PlatformKind | undefined): readonly string[] {
  return kind === undefined ? [] : requiredScopes(kind)
}

function failureGuidance(kind: ConnectionFailureKind): string | undefined {
  switch (kind) {
    case "unauthorized":
      return "アクセストークンが正しいか、有効期限が切れていないかを確認してください。"
    case "unreachable":
      return "ホスト URL が正しいか、この端末からアクセスできるかを確認してください。"
    case "unknown":
      return undefined
  }
}

export function PresentationalConnectionPage({
  kind,
  setKind,
  host,
  setHost,
  token,
  setToken,
  canSubmit,
  test,
  runTest,
  saved,
  save,
}: PresentationalConnectionPageProps) {
  const scopeNotes = requiredScopeNotes(kind)

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>接続設定</h1>
        <p className={styles.lead}>
          一括操作の対象にする GitHub / GitLab
          への接続を1つだけ設定する。切り替えは、ここで上書き保存すると反映される。
        </p>
      </div>

      <p className={styles.note}>
        トークンはこの端末のブラウザにのみ保存され、サーバーには送信されません。
      </p>

      <form
        className={styles.form}
        onSubmit={(event) => event.preventDefault()}
      >
        <fieldset className={styles.field}>
          <legend className={styles.label}>プラットフォーム種別</legend>
          <div className={styles.radioRow}>
            {PLATFORM_OPTIONS.map((option) => (
              <label key={option} className={styles.radioOption}>
                <input
                  type="radio"
                  name="platform-kind"
                  value={option}
                  checked={kind === option}
                  onChange={() => setKind(option)}
                />
                {platformLabel(option)}
              </label>
            ))}
          </div>
        </fieldset>

        <label className={styles.field} htmlFor="connection-host">
          <span className={styles.label}>ホスト URL</span>
          <input
            id="connection-host"
            className={styles.input}
            type="text"
            value={host}
            onChange={(event) => setHost(event.target.value)}
            placeholder={hostPlaceholder(kind)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        <label className={styles.field} htmlFor="connection-token">
          <span className={styles.label}>アクセストークン</span>
          <input
            id="connection-token"
            className={styles.input}
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        {scopeNotes.length > 0 && (
          <div className={styles.scopeNote}>
            <span className={styles.scopeNoteLabel}>必要なスコープの目安</span>
            <ul className={styles.scopeList}>
              {scopeNotes.map((scope) => (
                <li key={scope}>{scope}</li>
              ))}
            </ul>
            <p className={styles.scopeCaveat}>
              スコープが足りない場合でも保存はできる。実際に操作を行う際に権限不足として
              失敗する。
            </p>
          </div>
        )}

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={runTest}
            disabled={!canSubmit || test.status === "testing"}
          >
            {test.status === "testing" ? "確認中…" : "接続テストを実行"}
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={save}
            disabled={!canSubmit}
          >
            保存する
          </button>
          {saved && <span className={styles.savedHint}>保存しました</span>}
        </div>
      </form>

      {test.status === "success" && (
        <div className={styles.resultPanel} data-variant="success">
          <span className={styles.resultTitle}>接続に成功しました</span>
          <dl className={styles.resultList}>
            <div className={styles.resultRow}>
              <dt>ユーザー</dt>
              <dd>{test.result.username}</dd>
            </div>
            {test.result.scopes !== undefined && (
              <div className={styles.resultRow}>
                <dt>スコープ</dt>
                <dd>{test.result.scopes.join(", ")}</dd>
              </div>
            )}
            {test.result.expiresAt !== undefined && (
              <div className={styles.resultRow}>
                <dt>有効期限</dt>
                <dd>{test.result.expiresAt}</dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {test.status === "failure" && (
        <div className={styles.resultPanel} data-variant="failure">
          <span className={styles.resultTitle}>接続に失敗しました</span>
          <p className={styles.resultMessage}>{test.error.message}</p>
          {failureGuidance(test.error.kind) !== undefined && (
            <p className={styles.resultGuidance}>
              {failureGuidance(test.error.kind)}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
