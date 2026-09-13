import type { Namespace } from "@git-bulk-maestro/core"

function formatNamespaceCandidates(namespaces: readonly Namespace[]): string {
  return namespaces
    .map((namespace) => `  - ${namespace.path}(${namespace.label})`)
    .join("\n")
}

// `--namespace` は文字列1つなので、実体は `listNamespaces()` の結果を `path` で名前引きして
// 求める。見つからない場合は候補を出して終了する(対話プロンプトは持たない、CLIの方針)。
export async function resolveNamespace(
  listNamespaces: () => Promise<Namespace[]>,
  namespacePath: string | undefined,
): Promise<Namespace> {
  const namespaces = await listNamespaces()

  if (namespacePath === undefined) {
    console.error(
      [
        "--namespace を指定してください。指定できる Namespace:",
        formatNamespaceCandidates(namespaces),
      ].join("\n"),
    )
    process.exit(1)
  }

  const namespace = namespaces.find(
    (candidate) => candidate.path === namespacePath,
  )
  if (namespace === undefined) {
    console.error(
      [
        `Namespace "${namespacePath}" が見つかりません。指定できる Namespace:`,
        formatNamespaceCandidates(namespaces),
      ].join("\n"),
    )
    process.exit(1)
  }

  return namespace
}
