/**
 * 接続テストが失敗した理由の種類。レートリミットへの到達は `rateLimited`、401/403 は
 * `unauthorized`、ネットワーク到達不可は `unreachable`、それ以外は `unknown`。
 */
export type ConnectionFailureKind =
  | "unauthorized"
  | "unreachable"
  | "rateLimited"
  | "unknown"

/** 失敗の種類ごとの、利用者が次に確かめることの1行。案内できない種類は `undefined`。 */
export function connectionFailureGuidance(
  kind: ConnectionFailureKind,
): string | undefined {
  switch (kind) {
    case "unauthorized":
      return "アクセストークンが正しいか、有効期限が切れていないかを確認してください。"
    case "unreachable":
      return "ホスト URL が正しいか、この端末からアクセスできるかを確認してください。"
    case "rateLimited":
      return undefined
    case "unknown":
      return undefined
  }
}

/**
 * レートリミットへの到達の `ConnectionError`。プラットフォームの応答の原文は `cause` に残す。
 */
export function rateLimitedError(cause: unknown): ConnectionError {
  return new ConnectionError(
    "レートリミットに達しました(時間をおいて再実行してください)",
    "rateLimited",
    { cause },
  )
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
