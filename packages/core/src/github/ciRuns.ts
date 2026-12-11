import { Octokit } from "@octokit/rest"
import type {
  CiRun,
  CiRunStart,
  CiRunStatus,
  RepositoryRef,
} from "../domain/types"
import type { Connection, StartCiRunInput } from "../platform/adapter"
import { toGithubConnectionError, toGithubCreateError } from "./errors"

function client(connection: Connection): Octokit {
  return new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
  })
}

const COMPLETED_CONCLUSIONS: ReadonlyMap<string, CiRunStatus> = new Map([
  ["success", "succeeded"],
  ["failure", "failed"],
  ["timed_out", "failed"],
  ["startup_failure", "failed"],
  ["cancelled", "canceled"],
])

const UNFINISHED_STATUSES: ReadonlyMap<string, CiRunStatus> = new Map([
  ["queued", "waiting"],
  ["waiting", "waiting"],
  ["pending", "waiting"],
  ["requested", "waiting"],
  ["in_progress", "running"],
])

/**
 * ワークフロー実行の `status` と `conclusion` を CiRun の状態に写す。`completed` の結果は
 * `conclusion` が決め、それ以外は `status` が決める。知らない値は `other`。
 */
export function toGithubCiRunStatus(
  status: string | null | undefined,
  conclusion: string | null | undefined,
): CiRunStatus {
  if (status === "completed") {
    return COMPLETED_CONCLUSIONS.get(conclusion ?? "") ?? "other"
  }
  return UNFINISHED_STATUSES.get(status ?? "") ?? "other"
}

/**
 * ワークフローを `ref` で開始する。開始の応答(204)は実行の情報を持たないため、結果のリンクは
 * そのブランチのワークフローの実行一覧にする。リンクの組み立てに失敗しても、開始は済んでいる
 * ので失敗にしない。
 *
 * 失敗の理由はリポジトリごとの結果としてそのまま一覧に出るため、よくある失敗(手動での開始を
 * 許していない・権限が無い)は日本語の理由に置き換えて投げる。
 */
export async function startGithubCiRun(
  connection: Connection,
  repository: RepositoryRef,
  request: StartCiRunInput,
): Promise<CiRunStart> {
  const { workflow } = request
  if (workflow === undefined) {
    throw new Error("ワークフローを指定してください")
  }
  const octokit = client(connection)
  await octokit.rest.actions
    .createWorkflowDispatch({
      owner: repository.namespace,
      repo: repository.name,
      workflow_id: workflow,
      ref: request.ref,
      inputs: Object.fromEntries(
        request.inputs.map(({ key, value }) => [key, value]),
      ),
    })
    .catch((error) => {
      throw toGithubCreateError(error, "CI", request.ref, "開始")
    })

  const query = encodeURIComponent(`branch:${request.ref}`)
  const webUrl = await octokit.rest.repos
    .get({ owner: repository.namespace, repo: repository.name })
    .then(
      (repo) =>
        `${repo.data.html_url}/actions/workflows/${encodeURIComponent(workflow)}?query=${query}`,
      () => undefined,
    )
  return { ref: request.ref, webUrl }
}

/** `ref` の直近のワークフロー実行を1件引く。無ければ `undefined`。 */
export async function findLatestGithubCiRun(
  connection: Connection,
  repository: RepositoryRef,
  ref: string,
): Promise<CiRun | undefined> {
  const runs = await client(connection)
    .rest.actions.listWorkflowRunsForRepo({
      owner: repository.namespace,
      repo: repository.name,
      branch: ref,
      per_page: 1,
    })
    .catch((error) => {
      throw toGithubConnectionError(error)
    })
  const first = runs.data.workflow_runs[0]
  return first === undefined
    ? undefined
    : {
        status: toGithubCiRunStatus(first.status, first.conclusion),
        webUrl: first.html_url,
      }
}

/** ワークフローのファイル名で1件引き、あるかを返す。 */
export async function findGithubWorkflow(
  connection: Connection,
  repository: RepositoryRef,
  workflow: string,
): Promise<boolean> {
  return client(connection)
    .rest.actions.getWorkflow({
      owner: repository.namespace,
      repo: repository.name,
      workflow_id: workflow,
    })
    .then(
      () => true,
      (error) => {
        if (
          error instanceof Error &&
          "status" in error &&
          error.status === 404
        ) {
          return false
        }
        throw toGithubConnectionError(error)
      },
    )
}
