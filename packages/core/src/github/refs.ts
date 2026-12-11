import { Octokit } from "@octokit/rest"
import type { Branch, RefList, RepositoryRef, Tag } from "../domain/types"
import { REF_LIST_LIMIT } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGithubConnectionError } from "./errors"

const PER_PAGE = 100

interface RawRef {
  name: string
  commit: { sha: string }
}

function client(connection: Connection): Octokit {
  return new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
  })
}

// 一覧の応答に ref のページの URL は無いので、リポジトリのページから導出する。
async function repositoryUrl(
  octokit: Octokit,
  repository: RepositoryRef,
): Promise<string> {
  const response = await octokit.rest.repos.get({
    owner: repository.namespace,
    repo: repository.name,
  })
  return response.data.html_url
}

function treeUrl(repositoryHtmlUrl: string, name: string): string {
  const path = name.split("/").map(encodeURIComponent).join("/")
  return `${repositoryHtmlUrl}/tree/${path}`
}

async function collect(
  pages: AsyncIterable<{ data: RawRef[] }>,
): Promise<{ refs: RawRef[]; truncated: boolean }> {
  const refs: RawRef[] = []
  for await (const page of pages) {
    refs.push(...page.data)
    if (refs.length > REF_LIST_LIMIT) break
  }
  return {
    refs: refs.slice(0, REF_LIST_LIMIT),
    truncated: refs.length > REF_LIST_LIMIT,
  }
}

/** GitHub のブランチの一覧を最大 1,000 件取得する。失敗は `ConnectionError` を投げる。 */
export async function listGithubBranches(
  connection: Connection,
  repository: RepositoryRef,
): Promise<RefList<Branch>> {
  const octokit = client(connection)
  try {
    const [url, list] = await Promise.all([
      repositoryUrl(octokit, repository),
      collect(
        octokit.paginate.iterator(octokit.rest.repos.listBranches, {
          owner: repository.namespace,
          repo: repository.name,
          per_page: PER_PAGE,
        }),
      ),
    ])
    return {
      refs: list.refs.map((branch) => ({
        name: branch.name,
        commitSha: branch.commit.sha,
        webUrl: treeUrl(url, branch.name),
      })),
      truncated: list.truncated,
    }
  } catch (error) {
    throw toGithubConnectionError(error)
  }
}

/** GitHub のタグの一覧を最大 1,000 件取得する。失敗は `ConnectionError` を投げる。 */
export async function listAllGithubTags(
  connection: Connection,
  repository: RepositoryRef,
): Promise<RefList<Tag>> {
  const octokit = client(connection)
  try {
    const [url, list] = await Promise.all([
      repositoryUrl(octokit, repository),
      collect(
        octokit.paginate.iterator(octokit.rest.repos.listTags, {
          owner: repository.namespace,
          repo: repository.name,
          per_page: PER_PAGE,
        }),
      ),
    ])
    return {
      refs: list.refs.map((tag) => ({
        name: tag.name,
        commitSha: tag.commit.sha,
        webUrl: treeUrl(url, tag.name),
      })),
      truncated: list.truncated,
    }
  } catch (error) {
    throw toGithubConnectionError(error)
  }
}
