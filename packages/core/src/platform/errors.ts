/**
 * 接続テストが失敗した理由の種類。401/403 は `unauthorized`、ネットワーク到達不可は
 * `unreachable`、それ以外は `unknown`。
 */
export type ConnectionFailureKind = "unauthorized" | "unreachable" | "unknown"

/** 失敗の種類ごとの、利用者が次に確かめることの1行。案内できない種類は `undefined`。 */
export function connectionFailureGuidance(
  kind: ConnectionFailureKind,
): string | undefined {
  switch (kind) {
    case "unauthorized":
      return "アクセストークンが正しいか、有効期限が切れていないかを確認してください。"
    case "unreachable":
      return "ホスト URL が正しいか、この端末からアクセスできるかを確認してください。"
    case "unknown":
      return undefined
  }
}

/**
 * 接続テストの失敗。`PlatformAdapter.verifyConnection()` はこの例外を投げる形で失敗を返す。
 */
export class ConnectionError extends Error {
  kind: ConnectionFailureKind

  constructor(
    message: string,
    kind: ConnectionFailureKind,
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = "ConnectionError"
    this.kind = kind
  }
}
