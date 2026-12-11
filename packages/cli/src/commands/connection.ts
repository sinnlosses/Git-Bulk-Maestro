import {
  type Connection,
  createPlatformAdapter,
  type PlatformAdapter,
  platformLabel,
} from "@git-bulk-maestro/core"
import type { Command } from "commander"
import { loadConnection } from "../connection"
import { commandAction, type ExitCode } from "../exitCode"
import { printTable } from "../table"

export interface ConnectionTestParams {
  json: boolean
}

/**
 * `gbm connection test` の本体。失敗(`ConnectionError`)は捕まえず、`exitCodeOf()` に
 * 文面・案内・終了コード 1 を任せる。アクセストークンは受け取らない。
 */
export async function runConnectionTest(
  adapter: Pick<PlatformAdapter, "verifyConnection">,
  endpoint: Connection["endpoint"],
  params: ConnectionTestParams,
): Promise<ExitCode> {
  const identity = await adapter.verifyConnection()

  if (params.json) {
    console.log(
      JSON.stringify({
        platform: endpoint.kind,
        host: endpoint.baseUrl,
        username: identity.username,
        scopes: identity.scopes === undefined ? null : [...identity.scopes],
        expiresAt: identity.expiresAt ?? null,
      }),
    )
    return 0
  }

  const rows: string[][] = [
    ["項目", "値"],
    ["プラットフォーム", platformLabel(endpoint.kind)],
    ["ホスト", endpoint.baseUrl],
    ["ユーザー名", identity.username],
  ]
  if (identity.scopes !== undefined) {
    rows.push(["スコープ", identity.scopes.join(", ")])
  }
  if (identity.expiresAt !== undefined) {
    rows.push(["有効期限", identity.expiresAt])
  }
  printTable(rows)
  return 0
}

export default function registerConnectionCommands(program: Command): void {
  const connection = program
    .command("connection")
    .description("接続に関する操作")

  connection
    .command("test")
    .description(
      "現在の接続(設定ファイルと環境変数)で接続テストを行い、ユーザー名などを表示する",
    )
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .addHelpText(
      "after",
      "\n例:\n  gbm connection test\n  gbm connection test --json",
    )
    .action(
      commandAction(async (options: { json: boolean }) => {
        const resolved = loadConnection()
        return runConnectionTest(
          createPlatformAdapter(resolved),
          resolved.endpoint,
          { json: options.json },
        )
      }),
    )
}
