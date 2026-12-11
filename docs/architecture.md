# アーキテクチャ

確定している構造を書く。何を作るかは [requirements.md](requirements.md) が持つ。

## 全体像

```
                 ┌─────────────┐
  gbm (CLI) ───▶ │             │ ───▶ GitHub REST API
                 │    core     │
  Web UI    ───▶ │             │ ───▶ GitLab REST API
                 └─────────────┘
```

- `core` はプラットフォーム非依存のドメイン(`RepositoryRef`・`BulkReport`)と、一括実行の
  エンジン(`runBulk`)を持つ
- GitHub / GitLab の差分は `core/src/platform/` のアダプタに閉じ込める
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
| Web のスタイル | shadcn/ui(Radix UI + Tailwind CSS v4)。配色は `app/globals.css` の CSS 変数で持ち、`html[data-theme]` でダーク/ライトを切り替える |
| テスト         | vitest。root にだけ置き、`pnpm test` で全パッケージ分を走らせる |
| トークン       | CLI は環境変数、Web は `localStorage`(サーバーを持たないため)  |
| チーム共有     | 静的サイトを社内で配信し、各自のトークンで使う([ADR-0004](adr/0004-team-sharing-with-personal-tokens.md)) |
| API クライアント | `@octokit/rest` / `@gitbeaker/rest`([ADR-0003](adr/0003-official-sdks-for-platform-api.md)) |

## Web のコンポーネント規約

1ディレクトリ1コンポーネント。状態を持つ Container と見た目だけの Presentational を分け、
ロジックは同階層の `hooks/` に出す。

```
components/layouts/AppHeader/
├── AppHeader.tsx                 # Container(hooks を呼び、Presentational に渡す)
├── PresentationalAppHeader.tsx   # 見た目のみ。props で受けたものだけを描く
├── hooks/useAppHeader.ts         # 状態・導出ロジック
├── components/…                  # このコンポーネント専用の子
└── index.ts                      # 公開するものだけ re-export
```

- 画面単位のコンポーネントは `components/pages/<Name>/` に置き、`app/*/page.tsx` は
  それを1行で描くだけにする(ルーティングと画面実装を分ける)
- 見た目は Tailwind のクラスで書き、部品は `components/ui/` の shadcn/ui を使う。
  `components/ui/` は shadcn/ui の配布物をそのまま置く場所で、上の「1ディレクトリ1コンポーネント」の
  例外とする(足すときは `components.json` の設定で shadcn の CLI から生成する)
- 複数の画面が同じ形で使う見た目の部品(見出し・前提条件の案内・前回の実行)は
  `components/layouts/` に置く
- 横断的な関心事は `features/<name>/`(例: `features/theme`)、純粋なユーティリティと
  定数は `lib/`、共有型は `types/`

## ナビゲーションの追加手順

サイドバーとコマンドパレットは同じ定義(`lib/navGroups.ts`)を読む。画面を増やすときは
**`app/<route>/page.tsx` と `NAV_GROUPS` の項目を同時に足す**。片方だけ足すと、リンク先が
存在しない項目がサイドバーとパレットの両方に出る。

## 決まった要件

提供する一括操作の仕様と完成の定義は [requirements.md](requirements.md) にある(下敷きにした
デザインの仮モデルの読み取り結果は [design-mock.md](design-mock.md))。要点:

| 項目                 | 決定                                                                 |
| -------------------- | -------------------------------------------------------------------- |
| 対応プラットフォーム         | GitHub / GitLab の両方を中立語で抽象化(MR↔PR、パイプライン↔Actions)  |
| 有効な接続           | 常に1つ。1回の実行がプラットフォームをまたがない([ADR-0001](adr/0001-single-active-connection.md)) |
| 想定規模             | 10〜20 リポジトリ。キャッシュ・ページングは作らない([ADR-0002](adr/0002-small-scale-first.md)) |
| 対象リポジトリの指定 | Namespace を1つ選び、その中のリポジトリをチェックで選ぶ。選択は Namespace ごとにブラウザに記憶し、名前を付けた保存(セット)も定義ファイルも持たない |
| CLI                  | Web と同じ操作を名詞→動詞で提供(`gbm tag create` など)               |
| 最初に通す縦1本      | 接続設定 → Namespace の選択 → ダッシュボード → タグ作成(続けてブランチ作成) |
| 作らないもの         | helm 連携、セット、プリセット保存、キャッシュ、無限スクロール、リトライ、差分レポートの PDF 出力 |
| 差分レポートの出力   | 表・Markdown・CSV(PDF は作らない)                                   |
| ブランチ・タグ検索   | 部分一致と JavaScript の正規表現。照合はプラットフォームの検索 API に頼らずツールの中で行う |
| Web のルート         | [requirements.md](requirements.md)「画面と CLI の対応」の表が持つ    |
