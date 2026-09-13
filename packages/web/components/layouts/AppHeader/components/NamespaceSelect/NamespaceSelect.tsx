"use client"

import Link from "next/link"
import { useNamespaceSelect } from "./hooks/useNamespaceSelect"
import styles from "./NamespaceSelect.module.css"

/**
 * 対象 Namespace の選択。ダッシュボードを含むすべての画面の対象範囲に適用されるため、
 * 常駐する `AppHeader` に置く(`docs/design-mock.md`「画面をまたぐ仕掛け」)。
 *
 * 選べるのは1つ(`<select>` の単一選択)。ラベルは接続中のプラットフォームの語
 * (`namespaceLabel`)を使い、ここでプラットフォームの分岐は書かない。
 */
export function NamespaceSelect() {
  const state = useNamespaceSelect()

  switch (state.status) {
    case "connection-required":
      return (
        <Link href="/connection" className={styles.notice}>
          接続設定が必要です
        </Link>
      )
    case "loading":
      return <span className={styles.notice}>{state.label}を取得中…</span>
    case "empty":
      return <span className={styles.notice}>{state.label}がありません</span>
    case "error":
      return (
        <div className={styles.errorRow}>
          <span className={styles.errorNotice} title={state.message}>
            {state.label}の取得に失敗しました
          </span>
          <button
            type="button"
            className={styles.retryButton}
            onClick={state.onRetry}
          >
            再試行
          </button>
        </div>
      )
    case "ready":
      return (
        <label className={styles.wrap}>
          <span className={styles.label}>{state.label}</span>
          <select
            className={styles.select}
            value={state.selected?.path ?? ""}
            onChange={(event) => state.onSelect(event.target.value)}
          >
            <option value="" disabled>
              選択してください
            </option>
            {state.namespaces.map((namespace) => (
              <option key={namespace.path} value={namespace.path}>
                {namespace.label}
              </option>
            ))}
          </select>
        </label>
      )
  }
}
