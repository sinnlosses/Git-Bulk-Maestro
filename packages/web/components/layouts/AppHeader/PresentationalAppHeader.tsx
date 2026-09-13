import { ThemeToggleButton } from "../../../features/theme"
import styles from "./AppHeader.module.css"
import { NamespaceSelect } from "./components/NamespaceSelect/NamespaceSelect"
import type { useAppHeader } from "./hooks/useAppHeader"

export interface PresentationalAppHeaderProps
  extends ReturnType<typeof useAppHeader> {
  onOpenPalette: () => void
}

export function PresentationalAppHeader({
  brandName,
  logoMark,
  connection,
  connectionText,
  onOpenPalette,
}: PresentationalAppHeaderProps) {
  return (
    <header className={styles.topbar}>
      <div className={styles.brand}>
        <span className={styles.logoMark} aria-hidden="true">
          {logoMark}
        </span>
        <span className={styles.logoText}>{brandName}</span>
      </div>

      <div className={styles.namespace}>
        <NamespaceSelect />
      </div>

      <div className={styles.right}>
        <button
          type="button"
          className={styles.searchTrigger}
          onClick={onOpenPalette}
        >
          <span aria-hidden="true">⌕</span>
          <span className={styles.searchTriggerLabel}>画面・操作を検索</span>
          <span className={styles.searchTriggerKbd}>⌘K</span>
        </button>

        <div className={styles.connection}>
          <span
            className={styles.connectionDot}
            data-state={connection.status}
            aria-hidden="true"
          />
          {connectionText}
        </div>

        <ThemeToggleButton />
      </div>
    </header>
  )
}
