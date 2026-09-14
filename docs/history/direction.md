# タスク化が済んだ指示メモ

## 2026-09-14

生成したタスク: T-017 〜 T-019(項目1 → T-017/T-018/T-019。方針決めを T-017 に切り出し、
実装2件をその依存に置いた)。タスクにしなかった項目は無い。

- 読み取り系はキャッシュがあったほうがいいと思う。

## 2026-09-13

生成したタスク: T-001 〜 T-016(項目1 → T-001、項目2 → T-002、項目3 → T-003〜T-005、
項目4 → T-006/T-007、項目5 → T-008〜T-010、項目6 → T-011〜T-014、項目7 → T-015/T-016)。
「補足」の2点はタスクにせず、各タスクの `## 注意` と `docs/requirements.md` に反映した。

## 縦1本(接続設定 → Namespace の選択 → ダッシュボード → タグ作成)を実装する

要件は [docs/requirements.md](../docs/requirements.md) で確定済み。用語は
[CONTEXT.md](../CONTEXT.md)、背景は [docs/adr/](../docs/adr/) を参照。ここに書いた順序で
タスクに割ってほしい。

1. `core` のフォージアダプタの境界を、要件の語彙(Connection / Namespace / ChangeRequest /
   CiRun / TagProtection)に合わせて定義する。GitHub と GitLab の両方を同じ形で扱えることを
   型の上で示す
2. API クライアントを決める(未決。`core` がブラウザで動く必要があるため Node 専用 SDK は不可)
3. 接続設定 — 種別の明示選択・接続テスト・Web は `localStorage` / CLI は設定ファイル＋環境変数
4. Namespace の一覧取得と選択
5. ダッシュボード(リポジトリ / デフォルトブランチ / 未対応の変更リクエスト)と `gbm repo list`
6. タグ作成 — パターンの解決(採番・日時)、事前チェック、実行、`gbm tag create`
7. 実行の共通仕様 — 書き込みの同時実行は1つ、進捗表示、失敗分のみ再実行、30日の履歴

補足:

- 仮モデル `docs/Git-Bulk-Maestro.html` は **GitLab 専用・数百リポジトリ前提**で描かれている
  (中身の読み取り結果と開き方は [docs/design-mock.md](../docs/design-mock.md))。
  採用しないもの(セット・キャッシュ・無限スクロール・プリセット保存・helm 連携)は
  [docs/requirements.md](../docs/requirements.md)「前提と範囲」に列挙してある
- プロジェクト名は `Git Bulk Maestro`(仮モデルの見出しの `GitLab Maestro` ではない)
