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
