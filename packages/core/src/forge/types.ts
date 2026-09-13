/**
 * 対応するフォージ(リポジトリホスティング)の種別。
 *
 * GitHub と GitLab の差分はこのディレクトリのアダプタに閉じ込め、呼び出し側には
 * `ForgeKind` と共通インターフェースだけを見せる。
 */
export type ForgeKind = "github" | "gitlab"

/** 接続先の1つ。セルフホストを想定して種別と URL を対で持つ。 */
export interface ForgeEndpoint {
  kind: ForgeKind
  /** API のベース URL(例: `https://api.github.com`, `https://gitlab.example.com`) */
  baseUrl: string
}

/**
 * 一括操作の対象となるリポジトリ1件の参照。
 *
 * GitHub の owner(ユーザー/Organization)と GitLab の namespace(グループの入れ子を
 * `/` で連結したもの)を `namespace` として同じ形で扱う。
 */
export interface RepositoryRef {
  forge: ForgeKind
  namespace: string
  name: string
}

/** `namespace/name` 形式のパス。両フォージで API のパスに使える共通表現。 */
export function repositoryPath(ref: RepositoryRef): string {
  return `${ref.namespace}/${ref.name}`
}

/** 画面・CLI 出力に出す表示名。 */
export function forgeLabel(kind: ForgeKind): string {
  switch (kind) {
    case "github":
      return "GitHub"
    case "gitlab":
      return "GitLab"
  }
}
