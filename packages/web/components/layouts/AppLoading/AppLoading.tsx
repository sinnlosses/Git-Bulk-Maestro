import styles from "./AppLoading.module.css"

export interface AppLoadingProps {
  label?: string
}

/** 画面切り替え中の待ち表示。`AppLayout` の Suspense フォールバック。 */
export function AppLoading({ label = "読み込み中…" }: AppLoadingProps) {
  return (
    <div className={styles.wrap} role="status" aria-live="polite">
      <span className={styles.spinner} aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
