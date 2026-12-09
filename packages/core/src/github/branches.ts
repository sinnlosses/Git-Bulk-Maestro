import { Octokit } from "@octokit/rest"
import type { Branch, RepositoryRef } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGithubConnectionError } from "./errors"

function statusOf(error: unknown): number | undefined {
  if (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status
  }
  return undefined
}

function client(connection: Connection): Octokit {
  return new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
  })
}

// get-branch の `_links.html` は `https://github.com/<owner>/<repo>/tree/<branch>` の形。
// git/create-ref のレスポンスにはページの URL が無いので、元ブランチの URL からリポジトリの
// URL を取り出して、新しいブランチの URL を組み立てる。
function branchWebUrl(
  sourceHtmlUrl: unknown,
  name: string,
): string | undefined {
  if (typeof sourceHtmlUrl !== "string") return undefined
  const index = sourceHtmlUrl.lastIndexOf("/tree/")
  if (index === -1) return undefined
  return `${sourceHtmlUrl.slice(0, index)}/tree/${name}`
}

/**
 * 名前を指定してブランチを1件引く。存在しなければ `undefined`。それ以外の失敗は
 * `ConnectionError` を投げる。
 */
export async function findGithubBranch(
  connection: Connection,
  repository: RepositoryRef,
  name: string,
): Promise<Branch | undefined> {
  try {
    const response = await client(connection).rest.repos.getBranch({
      owner: repository.namespace,
      repo: repository.name,
      branch: name,
    })
    return {
      name: response.data.name,
      commitSha: response.data.commit.sha,
      webUrl: response.data._links?.html,
    }
  } catch (error) {
    if (statusOf(error) === 404) return undefined
    throw toGithubConnectionError(error)
  }
}

/**
 * `source` の最新コミットから `name` のブランチを作る。
 *
 * 失敗の理由はリポジトリごとの結果としてそのまま一覧に出るため、よくある失敗
 * (元ブランチが無い・同名がある・権限が無い)は日本語の理由に置き換えて投げる。
 */
export async function createGithubBranch(
  connection: Connection,
  repository: RepositoryRef,
  name: string,
  source: string,
): Promise<Branch> {
  const octokit = client(connection)

  const sourceBranch = await octokit.rest.repos
    .getBranch({
      owner: repository.namespace,
      repo: repository.name,
      branch: source,
    })
    .catch((error) => {
      if (statusOf(error) === 404) {
        throw new Error(`元ブランチがありません: ${source}`)
      }
      throw toGithubConnectionError(error)
    })

  const created = await octokit.rest.git
    .createRef({
      owner: repository.namespace,
      repo: repository.name,
      ref: `refs/heads/${name}`,
      sha: sourceBranch.data.commit.sha,
    })
    .catch((error) => {
      const status = statusOf(error)
      if (status === 422) {
        const message = error instanceof Error ? error.message : ""
        if (message.includes("already exists")) {
          throw new Error(`同名のブランチが既にあります: ${name}`)
        }
        throw new Error(`ブランチを作成できません(${message})`)
      }
      if (status === 403 || status === 404) {
        throw new Error(
          "ブランチを作成する権限がありません(トークンの権限を確認してください)",
        )
      }
      throw toGithubConnectionError(error)
    })

  return {
    name,
    commitSha: created.data.object.sha,
    webUrl: branchWebUrl(sourceBranch.data._links?.html, name),
  }
}
