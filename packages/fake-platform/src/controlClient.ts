import { CONTROL_PREFIX } from "./control"
import type { RepositorySeed } from "./seed"
import type { CiRun } from "./state"

export interface RepositorySummary {
  namespace: string
  name: string
  defaultBranch: string
}

export interface ControlClient {
  /** 初期状態に戻す(レートリミットの切り替えも解く)。 */
  reset: () => Promise<Response>
  setRateLimited: (limited: boolean) => Promise<Response>
  addRepository: (
    namespace: string,
    repository: RepositorySeed,
  ) => Promise<Response>
  /** `namespace` を省くと全 Namespace のリポジトリを返す。 */
  listRepositories: (namespace?: string) => Promise<RepositorySummary[]>
  ciRuns: (namespace: string, repository: string) => Promise<CiRun[]>
}

/** 偽プラットフォームの制御用の口(`/_control`)を叩くクライアント。`origin` は `FakePlatform.url`。 */
export function controlClient(origin: string): ControlClient {
  const base = `${origin}${CONTROL_PREFIX}`
  const post = (path: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const getJson = async <T>(path: string): Promise<T> => {
    const response = await fetch(`${base}${path}`)
    if (!response.ok) {
      throw new Error(`制御用の口の GET ${path} が ${response.status}`)
    }
    return (await response.json()) as T
  }

  return {
    reset: () => post("/reset"),
    setRateLimited: (limited) => post("/rate-limit", { limited }),
    addRepository: (namespace, repository) =>
      post("/repositories", { namespace, repository }),
    listRepositories: (namespace) =>
      getJson(
        namespace === undefined
          ? "/repositories"
          : `/repositories?${new URLSearchParams({ namespace })}`,
      ),
    ciRuns: (namespace, repository) =>
      getJson(`/ci-runs?${new URLSearchParams({ namespace, repository })}`),
  }
}
