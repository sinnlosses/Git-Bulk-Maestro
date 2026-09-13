/**
 * 保存する Namespace の選択。
 *
 * 選べるのは1つ(`docs/glossary.md`「Namespace」)なので配列にしない。一覧そのものは
 * 保存せず、接続先から都度取得したものと突き合わせるための `path` だけを持つ。
 */
export interface StoredNamespaceSelection {
  path: string
}

/**
 * `localStorage` のキー。
 *
 * `features/connection` の `gbm:connection` と同じ流儀で1つにまとめる。
 */
export const NAMESPACE_STORAGE_KEY = "gbm:namespace"
