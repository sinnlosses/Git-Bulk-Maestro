"use client"

import { useEffect, useRef } from "react"
import styles from "./CommandPalette.module.css"
import type { UseCommandPaletteResult } from "./hooks/useCommandPalette"

export interface CommandPaletteProps {
  palette: UseCommandPaletteResult
}

export function CommandPalette({ palette }: CommandPaletteProps) {
  const {
    open,
    closePalette,
    query,
    setQuery,
    groups,
    activeIndex,
    setActiveIndex,
    totalCount,
    onKeyDown,
  } = palette

  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  if (!open) return null

  let flatIndex = -1

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 背景クリックで閉じるための領域。キーボードからは Escape(onKeyDown)が同じ役割を果たす
    // biome-ignore lint/a11y/useKeyWithClickEvents: 同上
    <div className={styles.overlay} onClick={closePalette}>
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label="コマンドパレット"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className={styles.inputRow}>
          <span className={styles.inputIcon} aria-hidden="true">
            ⌕
          </span>
          <input
            ref={inputRef}
            className={styles.input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="画面・操作を検索…"
          />
          <button
            type="button"
            className={styles.escKey}
            onClick={closePalette}
          >
            esc
          </button>
        </div>

        <div className={styles.list}>
          {groups.map((group) => (
            <div key={group.label}>
              <div className={styles.groupLabel}>{group.label}</div>
              {group.items.map((item) => {
                flatIndex += 1
                const index = flatIndex
                const active = index === activeIndex
                return (
                  <button
                    type="button"
                    key={item.key}
                    className={
                      active
                        ? `${styles.item} ${styles.itemActive}`
                        : styles.item
                    }
                    onClick={item.run}
                    onMouseMove={() => setActiveIndex(index)}
                  >
                    <span className={styles.itemIcon} aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className={styles.itemTitle}>{item.title}</span>
                    <span className={styles.itemMeta}>{item.meta}</span>
                    <span className={styles.itemEnter} aria-hidden="true">
                      ↵
                    </span>
                  </button>
                )
              })}
            </div>
          ))}
          {totalCount === 0 && (
            <div className={styles.empty}>
              「{query}」に一致する項目はありません
            </div>
          )}
        </div>

        <div className={styles.footer}>
          <span className={styles.footerHint}>
            <span className={styles.kbd}>↑↓</span>移動
          </span>
          <span className={styles.footerHint}>
            <span className={styles.kbd}>↵</span>実行
          </span>
          <span className={styles.footerHint}>
            <span className={styles.kbd}>esc</span>閉じる
          </span>
          <span className={styles.footerCount}>{totalCount} 件</span>
        </div>
      </div>
    </div>
  )
}
