import { Gitlab } from "@gitbeaker/rest"
import type {
  CiRun,
  CiRunStart,
  CiRunStatus,
  RepositoryRef,
} from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection, StartCiRunInput } from "../platform/adapter"
import { toGitlabConnectionError, toGitlabCreateError } from "./errors"

function client(connection: Connection): InstanceType<typeof Gitlab> {
  return new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })
}

const PIPELINE_STATUSES: ReadonlyMap<string, CiRunStatus> = new Map([
  ["created", "waiting"],
  ["waiting_for_resource", "waiting"],
  ["preparing", "waiting"],
  ["pending", "waiting"],
  ["scheduled", "waiting"],
  ["running", "running"],
  ["success", "succeeded"],
  ["failed", "failed"],
  ["canceled", "canceled"],
  ["canceling", "canceled"],
  ["skipped", "other"],
  ["manual", "other"],
])

/** パイプラインの状態を CiRun の状態に写す。知らない値は `other`。 */
export function toGitlabCiRunStatus(status: string): CiRunStatus {
  return PIPELINE_STATUSES.get(status) ?? "other"
}

// 応答に web_url が無いことがあるので、実行時に確かめてから使う。
function webUrlOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

/**
 * `ref` でパイプラインを作る。
 *
 * 失敗の理由はリポジトリごとの結果としてそのまま一覧に出るため、よくある失敗(CI の設定が無い・
 * 権限が無い)は日本語の理由に置き換えて投げる。
 */
export async function startGitlabCiRun(
  connection: Connection,
  repository: RepositoryRef,
  request: StartCiRunInput,
): Promise<CiRunStart> {
  const created = await client(connection)
    .Pipelines.create(repositoryPath(repository), request.ref, {
      variables: request.inputs.map(({ key, value }) => ({ key, value })),
    })
    .catch((error) => {
      throw toGitlabCreateError(error, "CI", request.ref, "開始")
    })
  return { ref: request.ref, webUrl: webUrlOf(created.web_url) }
}

/** `ref` の直近のパイプラインを1件引く。無ければ `undefined`。 */
export async function findLatestGitlabCiRun(
  connection: Connection,
  repository: RepositoryRef,
  ref: string,
): Promise<CiRun | undefined> {
  const pipelines = await client(connection)
    .Pipelines.all(repositoryPath(repository), {
      ref,
      orderBy: "id",
      sort: "desc",
      perPage: 1,
      maxPages: 1,
    })
    .catch((error) => {
      throw toGitlabConnectionError(error)
    })
  const first = pipelines[0]
  return first === undefined
    ? undefined
    : {
        status: toGitlabCiRunStatus(first.status),
        webUrl: webUrlOf(first.web_url),
      }
}

/**
 * GitLab はリポジトリの CI 設定をそのまま使い、ワークフローを指定しない
 * (`ciWorkflowRequirement()` が `"none"`)。呼ばれても通信せず、あるものとして扱う。
 */
export async function findGitlabWorkflow(): Promise<boolean> {
  return true
}
