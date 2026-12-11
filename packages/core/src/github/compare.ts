import { Octokit } from "@octokit/rest"
import type { Comparison, RepositoryRef } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGithubConnectionError } from "./errors"

// 比較の API が1回で返すコミットの上限(GitHub の最大値)。超えた分は件数だけを持つ。
const PER_PAGE = 100

/**
 * `base` から `head` までのコミットを2点間の比較1リクエストで取る。`total` は全件の数で、
 * `commits` は `PER_PAGE` 件までに切られる。
 */
export async function compareGithubRefs(
  connection: Connection,
  repository: RepositoryRef,
  base: string,
  head: string,
): Promise<Comparison> {
  const comparison = await new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
  }).rest.repos
    .compareCommits({
      owner: repository.namespace,
      repo: repository.name,
      base,
      head,
      per_page: PER_PAGE,
    })
    .catch((error) => {
      throw toGithubConnectionError(error)
    })

  const data = comparison.data
  return {
    total: data.total_commits,
    commits: data.commits.map((commit) => ({
      sha: commit.sha,
      title: commit.commit.message.split("\n")[0] ?? "",
      author: commit.commit.author?.name ?? commit.author?.login ?? "",
      committedAt:
        commit.commit.author?.date ?? commit.commit.committer?.date ?? "",
      webUrl: commit.html_url,
    })),
    webUrl: data.html_url,
  }
}
