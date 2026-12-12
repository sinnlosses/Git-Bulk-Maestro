import type { Namespace } from "../domain/types"
import type { PlatformKind } from "./adapter"

/**
 * UI に出す表示語。
 *
 * 内部の名前は中立語で統一し(`docs/glossary.md`)、プラットフォームごとに違う語はここだけで
 * 持つ。`switch` に `default` を置かないのは、プラットフォームを増やしたときに型エラーで
 * 気づけるようにするため。
 */
export function platformLabel(kind: PlatformKind): string {
  switch (kind) {
    case "github":
      return "GitHub"
    case "gitlab":
      return "GitLab"
  }
}

/** Namespace の表示語。 */
export function namespaceLabel(kind: PlatformKind): string {
  switch (kind) {
    case "github":
      return "Organization"
    case "gitlab":
      return "グループ"
  }
}

/** Namespace の種別ごとの表示語。組織はプラットフォームの語、ユーザーは「ユーザー」。 */
export function namespaceKindLabel(
  platform: PlatformKind,
  kind: Namespace["kind"],
): string {
  switch (kind) {
    case "organization":
      return namespaceLabel(platform)
    case "user":
      return "ユーザー"
  }
}

/** ChangeRequest の表示語。 */
export function changeRequestLabel(kind: PlatformKind): string {
  switch (kind) {
    case "github":
      return "プルリクエスト"
    case "gitlab":
      return "MR"
  }
}

/** CiRun の表示語。 */
export function ciRunLabel(kind: PlatformKind): string {
  switch (kind) {
    case "github":
      return "ワークフロー実行"
    case "gitlab":
      return "パイプライン"
  }
}

/** CI 実行でワークフローの入力が要るか。要るなら Web と CLI は入力欄と検証を足す。 */
export type CiWorkflowRequirement = "required" | "none"

/** GitHub は `workflow_dispatch` を持つワークフローを指定して開始し、GitLab は CI 設定をそのまま使う。 */
export function ciWorkflowRequirement(
  kind: PlatformKind,
): CiWorkflowRequirement {
  switch (kind) {
    case "github":
      return "required"
    case "gitlab":
      return "none"
  }
}

/** 接続設定の入力の案内に出すホスト URL の例。 */
export function hostExample(kind: PlatformKind): string {
  switch (kind) {
    case "github":
      return "https://api.github.com(セルフホストは GitHub Enterprise Server の URL)"
    case "gitlab":
      return "https://gitlab.com(セルフホストは任意のドメイン)"
  }
}

/**
 * アクセストークンに要るスコープの案内。
 *
 * 足りないことを理由に保存や実行を拒否しないため(`docs/requirements.md`「接続設定」)、
 * 判定には使わず案内としてだけ出す。内容は各プラットフォームの公式の文書(権限とスコープの表)に従う。
 */
export function requiredScopes(kind: PlatformKind): readonly string[] {
  switch (kind) {
    case "github":
      return [
        "repo・read:org(classic トークン)",
        "Contents・Pull requests・Actions・Administration: Read and write / Metadata: Read-only(fine-grained トークン)",
      ]
    case "gitlab":
      return ["api(読み取りだけなら read_api)"]
  }
}
