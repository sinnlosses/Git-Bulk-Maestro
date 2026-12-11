import { Gitlab } from "@gitbeaker/rest"
import type { ChangeRequest, RepositoryRef } from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection, CreateChangeRequestInput } from "../platform/adapter"
import { toGitlabConnectionError, toGitlabCreateError } from "./errors"

// 想定規模(10〜20リポジトリ、ADR-0002)であれば、同じ組のオープンな変更リクエストは1ページに収まる。
const PER_PAGE = 100

// 下書きは、タイトルの接頭辞(`Draft: `)で表す。
const DRAFT_PREFIX = "Draft: "

function client(connection: Connection): InstanceType<typeof Gitlab> {
  return new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })
}

// MergeRequestSchema は Record<string, unknown> を継承しているため、web_url の型が string に
// 絞られない。実行時に確かめてから使う。
function webUrlOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

// 下書きは draft(現行)と work_in_progress(旧称のWIP)の両方で表れうるため両方見る。
function toChangeRequest(mergeRequest: {
  iid: number
  title: string
  draft?: boolean
  work_in_progress?: boolean
  web_url?: unknown
}): ChangeRequest {
  const draft =
    mergeRequest.draft === true || mergeRequest.work_in_progress === true
  return {
    number: mergeRequest.iid,
    title:
      draft && mergeRequest.title.startsWith(DRAFT_PREFIX)
        ? mergeRequest.title.slice(DRAFT_PREFIX.length)
        : mergeRequest.title,
    draft,
    webUrl: webUrlOf(mergeRequest.web_url),
  }
}

/**
 * `source` から `target` へのマージリクエストを作る。下書きはタイトルの接頭辞で表す。
 *
 * 失敗の理由はリポジトリごとの結果としてそのまま一覧に出るため、よくある失敗(同じ組が既に
 * ある・権限が無い)は日本語の理由に置き換えて投げる。
 */
export async function createGitlabChangeRequest(
  connection: Connection,
  repository: RepositoryRef,
  request: CreateChangeRequestInput,
): Promise<ChangeRequest> {
  const created = await client(connection)
    .MergeRequests.create(
      repositoryPath(repository),
      request.source,
      request.target,
      request.draft ? `${DRAFT_PREFIX}${request.title}` : request.title,
      { description: request.description },
    )
    .catch((error) => {
      throw toGitlabCreateError(
        error,
        "変更リクエスト",
        `${request.source} → ${request.target}`,
      )
    })
  return toChangeRequest(created)
}

/** 同じ `source` → `target` のオープンなマージリクエストを1件引く。 */
export async function findOpenGitlabChangeRequest(
  connection: Connection,
  repository: RepositoryRef,
  source: string,
  target: string,
): Promise<ChangeRequest | undefined> {
  const mergeRequests = await client(connection)
    .MergeRequests.all({
      projectId: repositoryPath(repository),
      state: "opened",
      sourceBranch: source,
      targetBranch: target,
      perPage: PER_PAGE,
    })
    .catch((error) => {
      throw toGitlabConnectionError(error)
    })
  const first = mergeRequests[0]
  return first === undefined ? undefined : toChangeRequest(first)
}

/** `source` が `target` より先のコミットを持つか。2点間の比較1リクエストで判定する。 */
export async function hasGitlabCommitsAhead(
  connection: Connection,
  repository: RepositoryRef,
  source: string,
  target: string,
): Promise<boolean> {
  const comparison = await client(connection)
    .Repositories.compare(repositoryPath(repository), target, source)
    .catch((error) => {
      throw toGitlabConnectionError(error)
    })
  return (comparison.commits?.length ?? 0) > 0
}
