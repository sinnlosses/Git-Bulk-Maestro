"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { isNavItemActive, NAV_GROUPS } from "../../../lib/navGroups"
import styles from "./AppSidebar.module.css"

export function AppSidebar() {
  const pathname = usePathname()

  return (
    <nav className={styles.sidebar} aria-label="メインナビゲーション">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className={styles.group}>
          <div className={styles.groupLabel}>{group.label}</div>
          {group.items.map((item) => {
            const active = isNavItemActive(pathname, item.href)
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={
                  active ? `${styles.item} ${styles.itemActive}` : styles.item
                }
              >
                <span className={styles.icon} aria-hidden="true">
                  {item.icon}
                </span>
                <span className={styles.label}>{item.label}</span>
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
