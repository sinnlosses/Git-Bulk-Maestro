# 境界の検査・状態管理・集計に zod・zustand・TanStack Query・remeda を使う

実装とテストの行数を減らすため、姉妹プロジェクト tsukumo が使っているライブラリのうち次の4つを採る。
依存は、使い始めるタスクがそのパッケージの `package.json` に足す。使い方は
[coding-standards.md](../coding-standards.md)が持つ。

| ライブラリ            | 用途                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| zod(v4)               | 外から入る値の検査(web の `localStorage`、`core` の SDK の例外、CLI の設定ファイルと環境変数、偽プラットフォームの要求) |
| remeda                | 手書きの並べ替え・集計。読みやすくなるときだけ使う                                                                      |
| zustand               | web の横断の状態。`packages/web/features/*/` の Provider の置き換え                                                     |
| @tanstack/react-query | web の非同期の状態。読み取りの土台 `useBulkRead()` と接続テストの、古い応答を捨てる手書きの状態の置き換え               |

## 検討した選択肢

- **temporal-polyfill**(見送り): 置き換えても行数が減らない。`core` の API が `Date` を受けるので、
  `web`・`cli`・テストへ広く波及する。独自の lint 規則を足さない方針のため、`Date` の使用禁止を機械で
  検査できず、混在したまま残る
- **tsukumo に無いライブラリ(p-limit・semver・hono・@commander-js/extra-typings)**(見送り):
  実績のある使い方を参照できない。導入の根拠を新しく立てる必要がある
- **happy-dom と @testing-library/react**(見送り): 部品の単体テストが増え、行数を減らす目的に反する。
  Web の検証は E2E が持つ
- **zustand の `persist`**(見送り): 保存の形が `{state, version}` に変わり、
  `packages/e2e/src/fixtures.ts` が書く素の JSON と、利用者のブラウザに残る保存値が読めなくなる。
  保存は今の `localStorage` の読み書きのまま、zod で検査して読む
- **何も足さずに手書きを整理する**(却下): 状態機械と境界の検査が手書きのまま残り、後続の整理の
  使い方が揃わない

## 結果

- **ADR-0002(キャッシュ優先表示を作らない)と TanStack Query は、既定値を絞れば両立する。**
  `QueryClient` は次の既定で作り、取得結果を表示の近道に使わない。
  - `retry: false`(リトライを作らない)
  - `refetchOnWindowFocus: false`・`refetchOnReconnect: false`(勝手に取り直さない)
  - 短い `gcTime`(使い終えた結果を残さない)
  - 保持する問い合わせは [ADR-0006](0006-keep-query-results-during-navigation.md)で改めた
- 鮮度は問い合わせごとに指定し、`QueryClient` の既定で変えない(tsukumo と同じ)
- zod は `safeParse` で受けて失敗を戻り値に畳み、型は `z.infer` で導く。`core` の依存になっても
  ブラウザで動く(Node 専用 API を使わない)
- remeda は名前付き import で使う。行数の削減それ自体は理由にしない。標準の慣用句で差が無いものは
  寄せない
- クライアント JS が増える。web の依存に zustand・TanStack Query が入るため、導入後に
  `pnpm --filter @git-conductor/web build` で確かめる
