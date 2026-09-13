# アーキテクチャ

現時点は**ガワ(骨組み)のみ**。確定している構造と、まだ決まっていない論点を分けて書く。

## 全体像

```
                 ┌─────────────┐
  gbm (CLI) ───▶ │             │ ───▶ GitHub REST API
                 │    core     │
  Web UI    ───▶ │             │ ───▶ GitLab REST API
                 └─────────────┘
```

- `core` はフォージ非依存のドメイン(`RepositoryRef`・`BulkReport`)と、一括実行の
  エンジン(`runBulk`)を持つ
- GitHub / GitLab の差分は `core/src/forge/` のアダプタに閉じ込める
- `cli` と `web` は `core` の上に薄く乗る。**操作のロジックを両者に重複して書かない**

## 決まっていること

| 項目           | 決定                                                          |
| -------------- | ------------------------------------------------------------- |
| モノレポ       | pnpm workspaces(`pnpm-workspace.yaml`、`packages/*`)          |
| pnpm           | 11 系(`packageManager: "pnpm@11.26.0"` で固定)                |
| 言語           | TypeScript(`strict` + `noUncheckedIndexedAccess`)              |
| Lint / Format  | biome(推奨プリセットのみ。独自ルールは追加しない)             |
| CLI            | commander、`bin` は `gbm`                                     |
| Web            | Next.js App Router + Static Export(`output: "export"`)        |
| Web のスタイル | CSS Modules + `data-theme` 切り替えの CSS 変数(ダーク/ライト) |
| テスト         | vitest。root にだけ置き、`pnpm test` で全パッケージ分を走らせる |
| トークン       | CLI は環境変数、Web は `localStorage`(サーバーを持たないため)  |

## Web のコンポーネント規約

1ディレクトリ1コンポーネント。状態を持つ Container と見た目だけの Presentational を分け、
ロジックは同階層の `hooks/` に出す。

```
components/layouts/AppHeader/
├── AppHeader.tsx                 # Container(hooks を呼び、Presentational に渡す)
├── PresentationalAppHeader.tsx   # 見た目のみ。props で受けたものだけを描く
├── AppHeader.module.css
├── hooks/useAppHeader.ts         # 状態・導出ロジック
├── components/…                  # このコンポーネント専用の子
└── index.ts                      # 公開するものだけ re-export
```

- 画面単位のコンポーネントは `components/pages/<Name>/` に置き、`app/*/page.tsx` は
  それを1行で描くだけにする(ルーティングと画面実装を分ける)
- 横断的な関心事は `features/<name>/`(例: `features/theme`)、純粋なユーティリティと
  定数は `lib/`、共有型は `types/`

## ナビゲーションの追加手順

サイドバーとコマンドパレットは同じ定義(`lib/navGroups.ts`)を読む。画面を増やすときは
**`app/<route>/page.tsx` と `NAV_GROUPS` の項目を同時に足す**。片方だけ足すと、リンク先が
存在しない項目がサイドバーとパレットの両方に出る。

## まだ決まっていないこと

- **どの一括操作を提供するか**(ブランチ/タグ作成、デフォルトブランチ変更、状態確認、
  コミット差分、PR/MR 作成 などが候補)。決まるまで `cli/src/commands/` は空のまま
- **対象リポジトリ定義のフォーマット**(ファイル形式・グループ指定・タグ絞り込み)
- **GitHub / GitLab の API クライアント**(公式 SDK を使うか `fetch` を直接叩くか)。
  `core` をブラウザでも動かす制約があるため、Node 専用 SDK は選べない
- **Web の画面構成**(ダッシュボード以外のルート)
- **レート制限・リトライの方針**
