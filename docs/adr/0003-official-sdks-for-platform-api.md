# プラットフォーム API は公式 SDK(`@octokit/rest` / `@gitbeaker/rest`)で呼ぶ

GitHub は `@octokit/rest`、GitLab は `@gitbeaker/rest` を `packages/core` の依存として使い、
`core/github/` と `core/gitlab/` のアダプタがそれぞれ `PlatformAdapter` を組み立てる
([ADR-0001](0001-single-active-connection.md))。エンドポイントごとの型とページングが用意されて
いることを、クライアント JS の増加と引き換えに採る。バージョンは参考実装(helm-yadokari)と
揃えた(`@octokit/rest` ^22.0.1・`@gitbeaker/rest` ^43.8.0)。

## 検討した選択肢

- **HTTP 呼び出しを注入して自前で書く**(却下): `core` の依存を0に保てて、クライアント JS も
  増えない。ただし使うエンドポイントは7本程度でも、ページング(両プラットフォームとも `Link`
  ヘッダ)とエラーの整形を2プラットフォーム分自前で持つことになる。参考実装と作りも揃わない
- **SDK を `cli` / `web` 側に置く**(却下): SDK を使うのはアダプタなので、SDK を外に出すと
  アダプタごと `core` の外に出る。CLI と Web でロジックが重複し、「差分は `core` に閉じる」
  (`CLAUDE.md`)が崩れる

## 結果

- **クライアント JS が 584KB → 919KB(+335KB、minify 後・gzip 前)に増える。** クライアント
  コンポーネントから両 SDK に到達させて `pnpm --filter @git-bulk-maestro/web build` した実測値。
  SDK は独立したチャンクに分かれるので、API を呼ぶ画面だけに載せる余地は残っている
- **`skipLibCheck: true` が前提。** 外すと `@gitbeaker/core` の型定義が `Blob` を参照している
  ため `packages/core` の typecheck が壊れる(`core` の `lib` は `ES2022` のみで DOM を持たない)。
  `tsconfig.base.json` からこの設定を消さないこと
- `core` は `fetch` を型として持たないままでよい。HTTP は SDK の内部に閉じる
- **テストでは SDK を `vi.mock` でモックする。** `core` に注入点が無いので、差し替えは vitest の
  モックに頼る
