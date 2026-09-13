# 進捗管理の詳細(このプロジェクト固有の部分)

`develop/tasks.json` / `develop/progress.md` / `develop/direction.md` でタスクを管理する運用の
**ルール本体(フィールド定義、`summary`・`difficulty`・`loopable` の基準、evidence の書き方、
アーカイブのトリガーと手順)は、ユーザー単位スキル `task-workflow` の `WORKFLOW.md` が正典**
(`~/.claude/skills/task-workflow/WORKFLOW.md`)。このファイルには、その運用のうち
**このプロジェクトでしか成り立たないこと**だけを書く。

## このプロジェクトの値(`develop/workflow.json`)

| キー            | 値            | 意味                                                               |
| --------------- | ------------- | ------------------------------------------------------------------ |
| `checkCommand`  | `pnpm check`  | タスクの受け入れ判定に使う。ドキュメントだけの変更でも省略しない   |
| `formatCommand` | `pnpm format` | 受け入れ前に走らせる整形(`biome format --write .`)                 |

それ以外(タスクIDの接頭辞 `T-`、アーカイブ先 `docs/history/`、アーカイブのトリガー
`done` 10件以上または 30KB超)は既定値のまま。

`pnpm check` は `lint` → `typecheck` → `test` の順に走る(root の `package.json`)。
`typecheck` は `pnpm -r` で全ワークスペース分、`test` は root の vitest がリポジトリ全体の
テストを拾う。**各パッケージに `test` スクリプトを置かない**(`CLAUDE.md`「依存の置き場」)。

## コミットメッセージ

タスクに対応するコミットは件名の先頭にタスクIDを置く(書式は正典「コミットメッセージ」)。
`docs/coding-standards.md`「タスク番号を書かない」がコードとドキュメントにタスク番号を書くことを
禁じているが、**コミットメッセージはその対象外**。IDはアーカイブ後も
`docs/history/tasks-archive.md` に `## T-XXX` の節として残るため、参照先が消えた識別子には
ならない。

タスクIDを持たない作業(要件定義、運用の変更、typo修正、アーカイブ)にはIDを付けない。
現在の `main` にある「プロジェクトのガワを作成」と、要件定義の2コミットがこれに当たる。

**このファイル自身もタスクIDを書かない**(`docs/coding-standards.md`「タスク番号を書かない」)。
どのタスクが何件あるかは `develop/tasks.json` と `develop/progress.md`「次にやること」を見る。

## ブランチ運用(未決)

正典は「ブランチ運用はプロジェクトの `CLAUDE.md` に従う」と定めているが、このプロジェクトの
`CLAUDE.md` は何も書いていない。現状はこうなっている:

| 作業                     | 置いた場所                              |
| ------------------------ | --------------------------------------- |
| プロジェクトのガワを作成 | `main` に直接                            |
| 要件定義とタスク登録     | `docs/requirements-and-tasks` ブランチ  |

**どちらに寄せるかを決めて、ここに書く。** 最初のタスクに着手する前に決めたい
(タスクごとに1コミットする運用なので、決めないままだとブランチが乱立する)。

## 現在の状態

- `develop/tasks.json`: 縦1本(接続設定 → Namespace の選択 → ダッシュボード → タグ作成 →
  実行基盤 → 履歴)のタスクを登録済み。すべて `todo` で、`done` は0件
- `docs/history/`: `direction.md` のみ。`tasks-archive.md` と `progress-archive.md` は
  アーカイブのトリガーを引いたときに作る(`done` が0件なので、まだ作らない)
- **依存の起点になる2件(`ForgeAdapter` の型定義と API クライアントの選定)が `loopable: "N"`**。
  `/loop` から回した `/next-task` はこれを選ばないので、ユーザーがいるセッションで
  `/next-task` を直接呼ぶか、会話の中で進める。この2件が終わるまで `/loop` は空回りする

## 要件定義の記録の行き先

正典は evidence に「設計変更の物語・撤回した案・実機検証の手順」を書かないと定めている。
このプロジェクトでそれらを残したいときの行き先:

| 残したいもの                     | 置き場所                                        |
| -------------------------------- | ----------------------------------------------- |
| 何を作るか(要件)                 | `docs/requirements.md`                          |
| 用語                             | `CONTEXT.md`(正典)・`docs/glossary.md`(識別子と補足) |
| 元に戻しにくい決定とその理由     | `docs/adr/`                                     |
| デザインの仮モデルから読んだこと | `docs/design-mock.md`                           |
| タスク化が済んだ指示メモ         | `docs/history/direction.md`(当時の記述のまま)   |
