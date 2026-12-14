import {
  createPlatformAdapter,
  namespaceKindLabel,
  type PlatformAdapter,
  type PlatformKind,
} from "@git-conductor/core"
import type { Command } from "commander"
import { loadConnection } from "../connection"
import { commandAction, type ExitCode } from "../exitCode"
import { printTable } from "../table"

export interface NamespaceListParams {
  json: boolean
}

/** `gcon namespace list` の本体。パスは `--namespace` にそのまま渡せる値。 */
export async function runNamespaceList(
  adapter: Pick<PlatformAdapter, "listNamespaces">,
  platform: PlatformKind,
  params: NamespaceListParams,
): Promise<ExitCode> {
  const namespaces = await adapter.listNamespaces()

  if (params.json) {
    console.log(
      JSON.stringify(
        namespaces.map(({ kind, path, label }) => ({ kind, path, label })),
      ),
    )
  } else if (namespaces.length === 0) {
    console.log("選べる Namespace がありません。")
  } else {
    printTable([
      ["種別", "パス", "表示名"],
      ...namespaces.map((namespace) => [
        namespaceKindLabel(platform, namespace.kind),
        namespace.path,
        namespace.label,
      ]),
    ])
  }
  return 0
}

export default function registerNamespaceCommands(program: Command): void {
  const namespace = program
    .command("namespace")
    .description("Namespace に関する操作")

  namespace
    .command("list")
    .description("選べる Namespace の一覧(種別・パス・表示名)を表示する")
    .option("--json", "人間向けの表示ではなく JSON で出力する", false)
    .addHelpText(
      "after",
      "\n例:\n  gcon namespace list\n  gcon namespace list --json",
    )
    .action(
      commandAction(async (options: { json: boolean }) => {
        const connection = loadConnection()
        return runNamespaceList(
          createPlatformAdapter(connection),
          connection.endpoint.kind,
          { json: options.json },
        )
      }),
    )
}
