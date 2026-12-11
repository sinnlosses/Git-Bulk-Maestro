// BranchSchema などは Record<string, unknown> を継承しているため、web_url の型が string に
// 絞られない。実行時に確かめてから使う。
export function webUrlOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

export function treeUrl(
  projectWebUrl: string | undefined,
  name: string,
): string | undefined {
  if (projectWebUrl === undefined) return undefined
  const path = name.split("/").map(encodeURIComponent).join("/")
  return `${projectWebUrl}/-/tree/${path}`
}
