/**
 * 接続テストが失敗した理由の種類。401/403 は `unauthorized`、ネットワーク到達不可は
 * `unreachable`、それ以外は `unknown`。
 */
export type ConnectionFailureKind = "unauthorized" | "unreachable" | "unknown"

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
