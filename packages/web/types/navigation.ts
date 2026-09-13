export interface NavItem {
  key: string
  label: string
  /** Next.js のルート。`app/<route>/page.tsx` が存在するものだけを載せる。 */
  href: string
  /** サイドバー・コマンドパレットに出す記号(1文字)。 */
  icon: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}
