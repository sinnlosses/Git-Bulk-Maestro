import { createHash } from "node:crypto"
import type {
  ChangeRequestSeed,
  CiRunSeedStatus,
  PlatformSeed,
  RepositorySeed,
} from "./seed"

/**
 * 偽プラットフォームのメモリ上のモデル。GitHub 互換の面と GitLab 互換の面がこの1つを共有し、
 * それぞれの応答の形に写す。
 */

export interface Commit {
  sha: string
  /** 履歴の先頭のコミットには無い。 */
  parentSha: string | undefined
  message: string
  /** ISO 8601 の日時。 */
  authoredAt: string
}

export interface ChangeRequest {
  /** リポジトリの中での連番(GitHub の number、GitLab の iid)。 */
  number: number
  title: string
  description: string
  state: "open" | "closed" | "merged"
  draft: boolean
  source: string
  target: string
}

export interface CiRun {
  /** リポジトリの中での連番。大きいほど新しい。 */
  id: number
  branch: string
  status: CiRunSeedStatus
  /** 開始時に渡された CiInput。種データの CiRun は空。 */
  inputs: Readonly<Record<string, string>>
}

export interface Repository {
  /** 全 Namespace を通した連番(GitHub の id、GitLab の project id)。 */
  id: number
  namespace: string
  name: string
  defaultBranch: string
  readOnly: boolean
  commits: Map<string, Commit>
  branches: Map<string, string>
  tags: Map<string, string>
  changeRequests: ChangeRequest[]
  workflows: readonly string[]
  /** 古い順(`id` の昇順)。 */
  ciRuns: CiRun[]
  ciDispatchDisabled: boolean
}

export interface Namespace {
  /** 宣言の順の連番(GitHub の Organization の id、GitLab の namespace の id)。 */
  id: number
  kind: "organization" | "user"
  path: string
  /** ユーザーは表示名、Organization は `path` と同じ値(`NamespaceSeed` を参照)。 */
  name: string
  repositories: Map<string, Repository>
}

export interface PlatformState {
  user: { id: number; username: string; name: string }
  /** 先頭が接続したユーザー自身の Namespace、続いて Organization(グループ)が宣言の順に並ぶ。 */
  namespaces: Map<string, Namespace>
}

/** 種データが自身と食い違っている(存在しないコミットを指す・名前の重複など)。 */
export class SeedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "SeedError"
  }
}

// 種データの日時は固定する。実行のたびに sha や日時が変わると、両方の面の結果を比べるテストが
// 揺れる。
const EPOCH = Date.UTC(2026, 0, 1)
const HOUR = 60 * 60 * 1000

function commitSha(namespace: string, repository: string, label: string) {
  return createHash("sha1")
    .update(`${namespace}/${repository}#${label}`)
    .digest("hex")
}

function commitAt(
  history: readonly Commit[],
  position: number,
  label: string,
): Commit {
  const commit = history[position - 1]
  if (commit === undefined) {
    throw new SeedError(
      `${label} が履歴の ${position} 件目を指していますが、履歴は ${history.length} 件です`,
    )
  }
  return commit
}

function buildChangeRequest(
  seed: ChangeRequestSeed,
  index: number,
  defaultBranch: string,
): ChangeRequest {
  return {
    number: index + 1,
    title: seed.title,
    description: "",
    state: seed.state ?? "open",
    draft: seed.draft ?? false,
    source: seed.source ?? `feature-${index + 1}`,
    target: seed.target ?? defaultBranch,
  }
}

function buildRepository(
  id: number,
  namespace: string,
  seed: RepositorySeed,
): Repository {
  const label = `${namespace}/${seed.name}`
  if (seed.history.length === 0) {
    throw new SeedError(`${label} の履歴が空です`)
  }

  const history: Commit[] = []
  seed.history.forEach((message, index) => {
    history.push({
      sha: commitSha(namespace, seed.name, `${index}`),
      parentSha: history[index - 1]?.sha,
      message,
      authoredAt: new Date(EPOCH + (id * 100 + index) * HOUR).toISOString(),
    })
  })
  const head = commitAt(history, history.length, label)

  const branches = new Map<string, string>([[seed.defaultBranch, head.sha]])
  for (const [name, position] of Object.entries(seed.branches ?? {})) {
    if (branches.has(name)) {
      throw new SeedError(`${label} のブランチ ${name} が重複しています`)
    }
    branches.set(name, commitAt(history, position, `${label} の ${name}`).sha)
  }

  const commits = new Map(history.map((commit) => [commit.sha, commit]))
  for (const [name, messages] of Object.entries(seed.aheadBranches ?? {})) {
    if (branches.has(name)) {
      throw new SeedError(`${label} のブランチ ${name} が重複しています`)
    }
    if (messages.length === 0) {
      throw new SeedError(`${label} の ${name} のコミットが空です`)
    }
    let parent = head
    messages.forEach((message, index) => {
      const commit: Commit = {
        sha: commitSha(namespace, seed.name, `${name}:${index}`),
        parentSha: parent.sha,
        message,
        authoredAt: new Date(
          EPOCH + (id * 100 + history.length + index) * HOUR,
        ).toISOString(),
      }
      commits.set(commit.sha, commit)
      parent = commit
    })
    branches.set(name, parent.sha)
  }

  const tags = new Map<string, string>()
  for (const [name, position] of Object.entries(seed.tags ?? {})) {
    tags.set(name, commitAt(history, position, `${label} の ${name}`).sha)
  }

  const ciRuns: CiRun[] = []
  for (const [branch, statuses] of Object.entries(seed.ciRuns ?? {})) {
    if (!branches.has(branch)) {
      throw new SeedError(
        `${label} の CiRun が無いブランチ ${branch} を指しています`,
      )
    }
    for (const status of [...statuses].reverse()) {
      ciRuns.push({ id: ciRuns.length + 1, branch, status, inputs: {} })
    }
  }

  return {
    id,
    namespace,
    name: seed.name,
    defaultBranch: seed.defaultBranch,
    readOnly: seed.readOnly ?? false,
    commits,
    branches,
    tags,
    changeRequests: (seed.changeRequests ?? []).map((changeRequest, index) =>
      buildChangeRequest(changeRequest, index, seed.defaultBranch),
    ),
    workflows: seed.workflows ?? [],
    ciRuns,
    ciDispatchDisabled: seed.ciDispatchDisabled ?? false,
  }
}

/** 種データからモデルを組み立てる。種データが食い違っていれば `SeedError` を投げる。 */
export function buildState(seed: PlatformSeed): PlatformState {
  const state: PlatformState = {
    user: { id: 1, username: seed.user.username, name: seed.user.name },
    namespaces: new Map(),
  }

  const declared = [
    {
      kind: "user" as const,
      path: seed.user.username,
      name: seed.user.name,
      repositories: seed.user.repositories,
    },
    ...seed.organizations.map((organization) => ({
      kind: "organization" as const,
      path: organization.path,
      name: organization.path,
      repositories: organization.repositories,
    })),
  ]
  for (const namespace of declared) {
    if (state.namespaces.has(namespace.path)) {
      throw new SeedError(`Namespace ${namespace.path} が重複しています`)
    }
    state.namespaces.set(namespace.path, {
      id: state.namespaces.size + 1,
      kind: namespace.kind,
      path: namespace.path,
      name: namespace.name,
      repositories: new Map(),
    })
    for (const repository of namespace.repositories) {
      addRepository(state, namespace.path, repository)
    }
  }

  return state
}

export function allRepositories(state: PlatformState): Repository[] {
  return [...state.namespaces.values()].flatMap((namespace) => [
    ...namespace.repositories.values(),
  ])
}

function nextRepositoryId(state: PlatformState): number {
  return Math.max(0, ...allRepositories(state).map(({ id }) => id)) + 1
}

/**
 * 既存の Namespace にリポジトリを足す。Namespace が無い・同名のリポジトリがある・種データが
 * 食い違っているときは `SeedError` を投げる。
 */
export function addRepository(
  state: PlatformState,
  namespacePath: string,
  seed: RepositorySeed,
): Repository {
  const namespace = state.namespaces.get(namespacePath)
  if (namespace === undefined) {
    throw new SeedError(`Namespace ${namespacePath} がありません`)
  }
  if (namespace.repositories.has(seed.name)) {
    throw new SeedError(`${namespacePath}/${seed.name} は既にあります`)
  }

  const repository = buildRepository(
    nextRepositoryId(state),
    namespacePath,
    seed,
  )
  namespace.repositories.set(repository.name, repository)
  return repository
}

/** `namespace/name` のリポジトリを引く。 */
export function findRepository(
  state: PlatformState,
  namespace: string,
  name: string,
): Repository | undefined {
  return state.namespaces.get(namespace)?.repositories.get(name)
}

// git が短縮 sha として受け付ける最短の長さ。
const MIN_SHA_PREFIX = 4

/**
 * ブランチ名・タグ名・sha(短縮を含む)をコミットに解決する。同名のブランチとタグがあれば
 * ブランチを採る。解決できなければ `undefined`。
 */
export function resolveRevision(
  repository: Repository,
  revision: string,
): Commit | undefined {
  const sha = repository.branches.get(revision) ?? repository.tags.get(revision)
  if (sha !== undefined) return repository.commits.get(sha)

  const exact = repository.commits.get(revision)
  if (exact !== undefined) return exact
  if (revision.length < MIN_SHA_PREFIX) return undefined

  const matches = [...repository.commits.values()].filter((commit) =>
    commit.sha.startsWith(revision),
  )
  return matches.length === 1 ? matches[0] : undefined
}

function ancestry(repository: Repository, commit: Commit): Commit[] {
  const chain: Commit[] = []
  let current: Commit | undefined = commit
  while (current !== undefined) {
    chain.push(current)
    current =
      current.parentSha === undefined
        ? undefined
        : repository.commits.get(current.parentSha)
  }
  return chain
}

export interface Comparison {
  /** `head` にあって `base` に無いコミット。古い順。 */
  ahead: Commit[]
  /** `base` にあって `head` に無いコミット。古い順。 */
  behind: Commit[]
  /** 両方の祖先のうち最も新しいもの。 */
  mergeBase: Commit | undefined
}

/** `base` と `head` の2点を比べる(`git log base..head` と `head..base`)。 */
export function compareCommits(
  repository: Repository,
  base: Commit,
  head: Commit,
): Comparison {
  const baseChain = ancestry(repository, base)
  const headChain = ancestry(repository, head)
  const baseShas = new Set(baseChain.map((commit) => commit.sha))
  const headShas = new Set(headChain.map((commit) => commit.sha))

  return {
    ahead: headChain.filter((commit) => !baseShas.has(commit.sha)).reverse(),
    behind: baseChain.filter((commit) => !headShas.has(commit.sha)).reverse(),
    mergeBase: headChain.find((commit) => baseShas.has(commit.sha)),
  }
}

export type SetDefaultBranchResult =
  | { status: "changed" }
  | { status: "read-only" }
  | { status: "missing-branch" }

/**
 * デフォルトブランチを `name` に変える。権限の不足はブランチの存在の確認より先に判定する
 * (書き込めないトークンには、ブランチの有無を明かさない)。
 */
export function setDefaultBranch(
  repository: Repository,
  name: string,
): SetDefaultBranchResult {
  if (repository.readOnly) return { status: "read-only" }
  if (!repository.branches.has(name)) return { status: "missing-branch" }
  repository.defaultBranch = name
  return { status: "changed" }
}

export interface CreateChangeRequestInput {
  source: string
  target: string
  title: string
  description: string
  draft: boolean
}

export type CreateChangeRequestResult =
  | { status: "created"; changeRequest: ChangeRequest }
  | { status: "read-only" }
  | { status: "missing-branch" }
  | { status: "exists" }

/**
 * オープンな変更リクエストを作る。権限の不足はブランチの存在と重複の確認より先に判定する
 * (書き込めないトークンには、リポジトリの中身を明かさない)。
 */
export function createChangeRequest(
  repository: Repository,
  input: CreateChangeRequestInput,
): CreateChangeRequestResult {
  if (repository.readOnly) return { status: "read-only" }
  if (
    !repository.branches.has(input.source) ||
    !repository.branches.has(input.target)
  ) {
    return { status: "missing-branch" }
  }
  if (findOpenChangeRequest(repository, input.source, input.target)) {
    return { status: "exists" }
  }

  const changeRequest: ChangeRequest = {
    number: repository.changeRequests.length + 1,
    title: input.title,
    description: input.description,
    state: "open",
    draft: input.draft,
    source: input.source,
    target: input.target,
  }
  repository.changeRequests.push(changeRequest)
  return { status: "created", changeRequest }
}

export function findOpenChangeRequest(
  repository: Repository,
  source: string,
  target: string,
): ChangeRequest | undefined {
  return repository.changeRequests.find(
    (changeRequest) =>
      changeRequest.state === "open" &&
      changeRequest.source === source &&
      changeRequest.target === target,
  )
}

export interface StartCiRunInput {
  branch: string
  /** GitHub の面だけが渡す。ワークフローのファイル名。 */
  workflow: string | undefined
  inputs: Readonly<Record<string, string>>
}

export type StartCiRunResult =
  | { status: "started"; run: CiRun }
  | { status: "read-only" }
  | { status: "missing-workflow" }
  | { status: "missing-branch" }
  | { status: "dispatch-disabled" }

/**
 * CiRun を開始する。開始した CiRun は待機中で、直後の取得で直近として読める。権限の不足は
 * ワークフローとブランチの存在の確認より先に判定する(書き込めないトークンには、リポジトリの
 * 中身を明かさない)。
 */
export function startCiRun(
  repository: Repository,
  input: StartCiRunInput,
): StartCiRunResult {
  if (repository.readOnly) return { status: "read-only" }
  if (
    input.workflow !== undefined &&
    !repository.workflows.includes(input.workflow)
  ) {
    return { status: "missing-workflow" }
  }
  if (!repository.branches.has(input.branch)) {
    return { status: "missing-branch" }
  }
  if (repository.ciDispatchDisabled) return { status: "dispatch-disabled" }

  const run: CiRun = {
    id: repository.ciRuns.length + 1,
    branch: input.branch,
    status: "queued",
    inputs: input.inputs,
  }
  repository.ciRuns.push(run)
  return { status: "started", run }
}

export type RefKind = "branch" | "tag"

export type CreateRefResult =
  | { status: "created"; commit: Commit }
  | { status: "read-only" }
  | { status: "exists" }
  | { status: "missing-commit" }

/**
 * ブランチかタグを `sha` のコミットに作る。権限の不足は存在の確認より先に判定する
 * (書き込めないトークンには、同名の有無を明かさない)。
 */
export function createRef(
  repository: Repository,
  kind: RefKind,
  name: string,
  sha: string,
): CreateRefResult {
  if (repository.readOnly) return { status: "read-only" }

  const refs = kind === "branch" ? repository.branches : repository.tags
  if (refs.has(name)) return { status: "exists" }

  const commit = repository.commits.get(sha)
  if (commit === undefined) return { status: "missing-commit" }

  refs.set(name, commit.sha)
  return { status: "created", commit }
}
