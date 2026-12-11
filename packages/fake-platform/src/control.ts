import { type FakeRequest, type FakeResponse, isRecord } from "./http"
import type { ChangeRequestSeed, RepositorySeed } from "./seed"
import {
  addRepository,
  findRepository,
  type PlatformState,
  type Repository,
  SeedError,
} from "./state"

/**
 * テストとデモから状態を操作する口。プラットフォームの API と紛れないよう、どちらの面の
 * 接頭辞とも違う `/_control` の下に置き、トークンを要求しない。
 */
export const CONTROL_PREFIX = "/_control"

export interface StateHolder {
  current: PlatformState
  /** `true` の間、面はトークンを確かめたあとのすべてのリクエストにレートリミットの応答を返す。 */
  rateLimited: boolean
  reset: () => void
}

function isPositionMap(value: unknown): value is Record<string, number> {
  return (
    isRecord(value) &&
    Object.values(value).every((position) => Number.isInteger(position))
  )
}

function isChangeRequestSeed(value: unknown): value is ChangeRequestSeed {
  return (
    isRecord(value) &&
    typeof value.title === "string" &&
    (value.state === undefined ||
      value.state === "open" ||
      value.state === "closed" ||
      value.state === "merged") &&
    (value.draft === undefined || typeof value.draft === "boolean")
  )
}

function isRepositorySeed(value: unknown): value is RepositorySeed {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.defaultBranch === "string" &&
    Array.isArray(value.history) &&
    value.history.every((message) => typeof message === "string") &&
    (value.branches === undefined || isPositionMap(value.branches)) &&
    (value.tags === undefined || isPositionMap(value.tags)) &&
    (value.changeRequests === undefined ||
      (Array.isArray(value.changeRequests) &&
        value.changeRequests.every(isChangeRequestSeed))) &&
    (value.readOnly === undefined || typeof value.readOnly === "boolean") &&
    (value.workflows === undefined ||
      (Array.isArray(value.workflows) &&
        value.workflows.every((file) => typeof file === "string"))) &&
    (value.ciDispatchDisabled === undefined ||
      typeof value.ciDispatchDisabled === "boolean")
  )
}

function summary(repository: Repository) {
  return {
    namespace: repository.namespace,
    name: repository.name,
    defaultBranch: repository.defaultBranch,
  }
}

function error(status: number, message: string): FakeResponse {
  return { status, body: { message } }
}

function listRepositories(
  state: PlatformState,
  namespace: string | null,
): FakeResponse {
  const namespaces =
    namespace === null
      ? [...state.namespaces.values()]
      : [state.namespaces.get(namespace)].filter((found) => found !== undefined)
  if (namespace !== null && namespaces.length === 0) {
    return error(404, `Namespace ${namespace} がありません`)
  }
  return {
    status: 200,
    body: namespaces.flatMap((found) =>
      [...found.repositories.values()].map(summary),
    ),
  }
}

function createRepository(state: PlatformState, body: unknown): FakeResponse {
  if (
    !isRecord(body) ||
    typeof body.namespace !== "string" ||
    !isRepositorySeed(body.repository)
  ) {
    return error(
      400,
      "本文は { namespace: string, repository: RepositorySeed } の形にしてください",
    )
  }
  if (!state.namespaces.has(body.namespace)) {
    return error(404, `Namespace ${body.namespace} がありません`)
  }
  if (findRepository(state, body.namespace, body.repository.name)) {
    return error(
      409,
      `${body.namespace}/${body.repository.name} は既にあります`,
    )
  }
  try {
    return {
      status: 201,
      body: summary(addRepository(state, body.namespace, body.repository)),
    }
  } catch (caught) {
    if (caught instanceof SeedError) return error(422, caught.message)
    throw caught
  }
}

/** `/_control` を除いた経路を受け持つ。 */
export function handleControl(
  request: FakeRequest,
  holder: StateHolder,
): FakeResponse {
  if (request.path === "/reset" && request.method === "POST") {
    holder.reset()
    return { status: 204 }
  }
  if (request.path === "/rate-limit" && request.method === "POST") {
    if (!isRecord(request.body) || typeof request.body.limited !== "boolean") {
      return error(400, "本文は { limited: boolean } の形にしてください")
    }
    holder.rateLimited = request.body.limited
    return { status: 204 }
  }
  if (request.path === "/repositories" && request.method === "GET") {
    return listRepositories(holder.current, request.query.get("namespace"))
  }
  if (request.path === "/ci-runs" && request.method === "GET") {
    const repository = findRepository(
      holder.current,
      request.query.get("namespace") ?? "",
      request.query.get("repository") ?? "",
    )
    if (repository === undefined) {
      return error(404, "namespace と repository で指すリポジトリがありません")
    }
    return { status: 200, body: repository.ciRuns }
  }
  if (request.path === "/repositories" && request.method === "POST") {
    return createRepository(holder.current, request.body)
  }
  return error(
    404,
    `制御用の口に ${request.method} ${request.path} はありません`,
  )
}
