import { z } from "zod"
import {
  dispatch,
  type FakeRequest,
  type FakeResponse,
  type Route,
  route,
} from "./http"
import { repositorySeedSchema } from "./seed"
import {
  addRepository,
  allRepositories,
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

const createRepositoryBody = z.object({
  namespace: z.string(),
  repository: repositorySeedSchema,
})

const rateLimitBody = z.object({ limited: z.boolean() })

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
  if (namespace === null) {
    return { status: 200, body: allRepositories(state).map(summary) }
  }
  const found = state.namespaces.get(namespace)
  if (found === undefined) {
    return error(404, `Namespace ${namespace} がありません`)
  }
  return { status: 200, body: [...found.repositories.values()].map(summary) }
}

function createRepository(state: PlatformState, body: unknown): FakeResponse {
  const parsed = createRepositoryBody.safeParse(body)
  if (!parsed.success) {
    return error(
      400,
      "本文は { namespace: string, repository: RepositorySeed } の形にしてください",
    )
  }
  const { namespace, repository } = parsed.data
  if (!state.namespaces.has(namespace)) {
    return error(404, `Namespace ${namespace} がありません`)
  }
  if (findRepository(state, namespace, repository.name)) {
    return error(409, `${namespace}/${repository.name} は既にあります`)
  }
  try {
    return {
      status: 201,
      body: summary(addRepository(state, namespace, repository)),
    }
  } catch (caught) {
    if (caught instanceof SeedError) return error(422, caught.message)
    throw caught
  }
}

/** `/_control` を除いた経路を受け持つ。 */
const ROUTES: readonly Route<StateHolder>[] = [
  route("POST", "/reset", (_call, holder) => {
    holder.reset()
    return { status: 204 }
  }),
  route("POST", "/rate-limit", ({ request }, holder) => {
    const parsed = rateLimitBody.safeParse(request.body)
    if (!parsed.success) {
      return error(400, "本文は { limited: boolean } の形にしてください")
    }
    holder.rateLimited = parsed.data.limited
    return { status: 204 }
  }),
  route("GET", "/repositories", ({ request }, holder) =>
    listRepositories(holder.current, request.query.get("namespace")),
  ),
  route("GET", "/ci-runs", ({ request }, holder) => {
    const repository = findRepository(
      holder.current,
      request.query.get("namespace") ?? "",
      request.query.get("repository") ?? "",
    )
    if (repository === undefined) {
      return error(404, "namespace と repository で指すリポジトリがありません")
    }
    return { status: 200, body: repository.ciRuns }
  }),
  route("POST", "/repositories", ({ request }, holder) =>
    createRepository(holder.current, request.body),
  ),
]

export function handleControl(
  request: FakeRequest,
  holder: StateHolder,
): FakeResponse {
  return (
    dispatch(ROUTES, request, holder) ??
    error(404, `制御用の口に ${request.method} ${request.path} はありません`)
  )
}
