import type { Octokit } from "@octokit/rest"
import type { RepositoryRef } from "../domain/types"

// 一覧の応答に ref のページの URL は無いので、リポジトリのページから導出する。
export async function repositoryUrl(
  octokit: Octokit,
  repository: RepositoryRef,
): Promise<string> {
  const response = await octokit.rest.repos.get({
    owner: repository.namespace,
    repo: repository.name,
  })
  return response.data.html_url
}

export function treeUrl(repositoryHtmlUrl: string, name: string): string {
  const path = name.split("/").map(encodeURIComponent).join("/")
  return `${repositoryHtmlUrl}/tree/${path}`
}
