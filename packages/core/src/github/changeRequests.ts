import { Octokit } from "@octokit/rest"
import type { ChangeRequest, RepositoryRef } from "../domain/types"
import type { Connection, CreateChangeRequestInput } from "../platform/adapter"
import { toGithubConnectionError, toGithubCreateError } from "./errors"

function client(connection: Connection): Octokit {
  return new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
  })
}

// pull-request-simple の draft は省略されることがあり、その場合は下書きではない。
function toChangeRequest(pull: {
  number: number
  title: string
  draft?: boolean
  html_url: string
}): ChangeRequest {
  return {
    number: pull.number,
    title: pull.title,
    draft: pull.draft === true,
    webUrl: pull.html_url,
  }
}

/**
 * `source` から `target` へのプルリクエストを作る。`head` はリポジトリ内のブランチ名をそのまま
 * 渡す(フォークからの作成は扱わない)。
 *
 * 失敗の理由はリポジトリごとの結果としてそのまま一覧に出るため、よくある失敗(同じ組が既にある・
 * 権限が無い)は日本語の理由に置き換えて投げる。
 */
export async function createGithubChangeRequest(
  connection: Connection,
  repository: RepositoryRef,
  request: CreateChangeRequestInput,
): Promise<ChangeRequest> {
  const created = await client(connection)
    .rest.pulls.create({
      owner: repository.namespace,
      repo: repository.name,
      head: request.source,
      base: request.target,
      title: request.title,
      body: request.description,
      draft: request.draft,
    })
    .catch((error) => {
      throw toGithubCreateError(
        error,
        "変更リクエスト",
        `${request.source} → ${request.target}`,
      )
    })
  return toChangeRequest(created.data)
}

/**
 * 同じ `source` → `target` のオープンなプルリクエストを1件引く。一覧の `head` は
 * `<owner>:<ブランチ名>` の形で絞る。
 */
export async function findOpenGithubChangeRequest(
  connection: Connection,
  repository: RepositoryRef,
  source: string,
  target: string,
): Promise<ChangeRequest | undefined> {
  const pulls = await client(connection)
    .rest.pulls.list({
      owner: repository.namespace,
      repo: repository.name,
      state: "open",
      head: `${repository.namespace}:${source}`,
      base: target,
      per_page: 1,
    })
    .catch((error) => {
      throw toGithubConnectionError(error)
    })
  const first = pulls.data[0]
  return first === undefined ? undefined : toChangeRequest(first)
}

/** `source` が `target` より先のコミットを持つか。2点間の比較1リクエストで判定する。 */
export async function hasGithubCommitsAhead(
  connection: Connection,
  repository: RepositoryRef,
  source: string,
  target: string,
): Promise<boolean> {
  const comparison = await client(connection)
    .rest.repos.compareCommits({
      owner: repository.namespace,
      repo: repository.name,
      base: target,
      head: source,
    })
    .catch((error) => {
      throw toGithubConnectionError(error)
    })
  return comparison.data.ahead_by > 0
}
