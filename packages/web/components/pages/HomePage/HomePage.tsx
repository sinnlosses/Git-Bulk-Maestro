import styles from "./HomePage.module.css"

const PACKAGES = [
  {
    name: "packages/core",
    body: "プラットフォーム非依存のドメインと一括実行エンジン。GitHub / GitLab の差分はアダプタに閉じる。",
  },
  {
    name: "packages/cli",
    body: "commander ベースの gbm。サブコマンドは未登録。",
  },
  {
    name: "packages/web",
    body: "この画面。Next.js Static Export で、ブラウザから直接 API を呼ぶ前提。",
  },
]

const UNDECIDED = [
  "提供する一括操作(ブランチ/タグ作成、状態確認、PR・MR 作成 など)",
  "対象リポジトリ定義のフォーマット",
  "GitHub / GitLab の API クライアントの選定",
]

/** ダッシュボード。現時点はガワなので、構成と未決事項の掲示板として置いている。 */
export function HomePage() {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>ダッシュボード</h1>
        <p className={styles.lead}>
          GitHub / GitLab
          上の複数リポジトリに一括操作を掛けるためのツール。まだ骨組みだけで、
          操作はひとつも実装していない。設計の全体像は{" "}
          <span className={styles.code}>docs/architecture.md</span> を参照。
        </p>
      </div>

      <div className={styles.cards}>
        {PACKAGES.map((item) => (
          <div key={item.name} className={styles.card}>
            <span className={styles.cardName}>{item.name}</span>
            <p className={styles.cardBody}>{item.body}</p>
          </div>
        ))}
      </div>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>これから決めること</h2>
        <ul className={styles.todoList}>
          {UNDECIDED.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
