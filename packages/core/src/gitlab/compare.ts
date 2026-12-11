import { Gitlab } from "@gitbeaker/rest"
import type { Comparison, RepositoryRef } from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGitlabConnectionError } from "./errors"

/**
 * `base` から `head` までのコミットを2点間の比較1リクエストで取る。GitLab の比較は全件を
 * 返すので、`total` は `commits` の件数と同じになる。
 */
export async function compareGitlabRefs(
  connection: Connection,
  repository: RepositoryRef,
  base: string,
  head: string,
): Promise<Comparison> {
  const comparison = await new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  }).Repositories.compare(repositoryPath(repository), base, head).catch(
    (error) => {
      throw toGitlabConnectionError(error)
    },
  )

  // 応答の型は Record<string, unknown> を継承していて、欄の型が絞られない場合がある。
  const commits = (comparison.commits ?? []).map((commit) => ({
    sha: String(commit.id),
    title: String(commit.title),
    author: String(commit.author_name),
    committedAt: String(commit.authored_date),
    webUrl: typeof commit.web_url === "string" ? commit.web_url : undefined,
  }))
  const webUrl = comparison.web_url
  return {
    total: commits.length,
    commits,
    webUrl: typeof webUrl === "string" ? webUrl : undefined,
  }
}
