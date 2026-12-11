import type { IncomingHttpHeaders } from "node:http"
import {
  type FakeRequest,
  type FakeResponse,
  isRecord,
  positiveInteger,
  type Surface,
} from "./http"
import type { CiRunSeedStatus } from "./seed"
import {
  type ChangeRequest,
  type CiRun,
  type Commit,
  compareCommits,
  createChangeRequest,
  createRef,
  type Namespace,
  type PlatformState,
  type RefKind,
  type Repository,
  resolveRevision,
  setDefaultBranch,
  startCiRun,
} from "./state"
import { FAKE_PLATFORM_TOKEN } from "./token"

// 応答の欄は @gitbeaker/core の型定義(dist/index.d.ts)の同名のスキーマから、アダプタが読む
// 欄と必須の欄を拾っている。スキーマ名は各関数の上に書く。

const API_PREFIX = "/api/v4"
const TOKEN_SCOPES = ["api"]
const TOKEN_EXPIRES_AT = "2027-12-31"

function gitlabError(status: number, message: string): FakeResponse {
  return { status, body: { message } }
}

const NOT_FOUND = gitlabError(404, "404 Not Found")
const FORBIDDEN = gitlabError(403, "403 Forbidden")

// @gitbeaker/rest は `token` を `PRIVATE-TOKEN`、`oauthToken` を `Authorization: Bearer` で送る。
function tokenOf(headers: IncomingHttpHeaders): string | undefined {
  const privateToken = headers["private-token"]
  if (typeof privateToken === "string") return privateToken
  const match = /^bearer\s+(.+)$/i.exec(headers.authorization ?? "")
  return match?.[1]
}

/** 面の接続先(`host`)から見た Web の URL。GitLab は API と Web が同じホストに乗る。 */
function webUrl(request: FakeRequest, path: string): string {
  return `${request.baseUrl}/${path}`
}

// UserSchema(ExpandedUserSchema の一部)
function currentUser(request: FakeRequest, state: PlatformState) {
  const { id, username, name } = state.user
  return {
    id,
    username,
    name,
    state: "active",
    avatar_url: "",
    web_url: webUrl(request, username),
    created_at: "2026-01-01T00:00:00Z",
    is_admin: false,
    bot: false,
    email: `${username}@example.com`,
    namespace_id: state.namespaces.get(username)?.id ?? null,
  }
}

// PersonalAccessTokenSchema。`token`(値そのもの)は作成時にしか返らないので載せない。
function currentToken(state: PlatformState) {
  return {
    id: 1,
    name: "fake-platform",
    revoked: false,
    created_at: "2026-01-01T00:00:00Z",
    scopes: TOKEN_SCOPES,
    user_id: state.user.id,
    last_used_at: "2026-01-01T00:00:00Z",
    active: true,
    expires_at: TOKEN_EXPIRES_AT,
  }
}

// CondensedNamespaceSchema
function namespaceJson(request: FakeRequest, namespace: Namespace) {
  return {
    id: namespace.id,
    name: namespace.name,
    path: namespace.path,
    kind: namespace.kind === "user" ? "user" : "group",
    full_path: namespace.path,
    parent_id: null,
    avatar_url: null,
    web_url: webUrl(
      request,
      namespace.kind === "user" ? namespace.path : `groups/${namespace.path}`,
    ),
  }
}

// SimpleProjectSchema
function projectJson(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
) {
  const namespace = state.namespaces.get(repository.namespace)
  const pathWithNamespace = `${repository.namespace}/${repository.name}`
  return {
    id: repository.id,
    name: repository.name,
    path: repository.name,
    name_with_namespace: `${namespace?.name ?? repository.namespace} / ${repository.name}`,
    path_with_namespace: pathWithNamespace,
    description: null,
    created_at: "2026-01-01T00:00:00Z",
    default_branch: repository.defaultBranch,
    topics: [],
    ssh_url_to_repo: `git@fake-platform.invalid:${pathWithNamespace}.git`,
    http_url_to_repo: `${webUrl(request, pathWithNamespace)}.git`,
    web_url: webUrl(request, pathWithNamespace),
    readme_url: null,
    forks_count: 0,
    avatar_url: null,
    star_count: 0,
    last_activity_at: "2026-01-01T00:00:00Z",
    visibility: "public",
    archived: false,
    namespace:
      namespace === undefined ? null : namespaceJson(request, namespace),
  }
}

// CommitSchema
function commitJson(
  request: FakeRequest,
  repository: Repository,
  commit: Commit,
) {
  const [title = ""] = commit.message.split("\n")
  return {
    id: commit.sha,
    short_id: commit.sha.slice(0, 8),
    created_at: commit.authoredAt,
    parent_ids: commit.parentSha === undefined ? [] : [commit.parentSha],
    title,
    message: commit.message,
    author_name: "Demo User",
    author_email: "demo-user@example.com",
    authored_date: commit.authoredAt,
    committer_name: "Demo User",
    committer_email: "demo-user@example.com",
    committed_date: commit.authoredAt,
    web_url: webUrl(
      request,
      `${repository.namespace}/${repository.name}/-/commit/${commit.sha}`,
    ),
  }
}

const MERGE_REQUEST_STATES: Readonly<Record<ChangeRequest["state"], string>> = {
  open: "opened",
  closed: "closed",
  merged: "merged",
}

// MergeRequestSchema の一部
function mergeRequestJson(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
  mergeRequest: ChangeRequest,
) {
  return {
    id: repository.id * 1000 + mergeRequest.number,
    iid: mergeRequest.number,
    project_id: repository.id,
    title: mergeRequest.draft
      ? `Draft: ${mergeRequest.title}`
      : mergeRequest.title,
    state: MERGE_REQUEST_STATES[mergeRequest.state],
    draft: mergeRequest.draft,
    work_in_progress: mergeRequest.draft,
    description: mergeRequest.description,
    source_branch: mergeRequest.source,
    target_branch: mergeRequest.target,
    author: currentUser(request, state),
    web_url: webUrl(
      request,
      `${repository.namespace}/${repository.name}/-/merge_requests/${mergeRequest.number}`,
    ),
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  }
}

// TagSchema。軽量タグなので message は null、リリースは持たない。
function tagJson(
  request: FakeRequest,
  repository: Repository,
  name: string,
  commit: Commit,
) {
  return {
    name,
    message: null,
    target: commit.sha,
    commit: commitJson(request, repository, commit),
    release: null,
    protected: false,
    created_at: null,
  }
}

// BranchSchema
function branchJson(
  request: FakeRequest,
  repository: Repository,
  name: string,
  commit: Commit,
) {
  const {
    web_url: _,
    created_at: __,
    ...branchCommit
  } = commitJson(request, repository, commit)
  return {
    name,
    merged: false,
    protected: false,
    default: name === repository.defaultBranch,
    developers_can_push: !repository.readOnly,
    developers_can_merge: !repository.readOnly,
    can_push: !repository.readOnly,
    web_url: webUrl(
      request,
      `${repository.namespace}/${repository.name}/-/tree/${name}`,
    ),
    commit: branchCommit,
  }
}

const DEFAULT_PER_PAGE = 20
const MAX_PER_PAGE = 100

/**
 * `page`・`per_page` で切り出し、GitLab と同じ `X-Total` などのヘッダと `Link` を付ける。
 * Gitbeaker は `Link` の `next` を辿って全ページを集める。
 */
function paginate(request: FakeRequest, items: readonly unknown[]) {
  const perPage = Math.min(
    positiveInteger(request.query.get("per_page"), DEFAULT_PER_PAGE),
    MAX_PER_PAGE,
  )
  const page = positiveInteger(request.query.get("page"), 1)
  const totalPages = Math.max(1, Math.ceil(items.length / perPage))

  const linkTo = (target: number, rel: string) => {
    const query = new URLSearchParams(request.query)
    query.set("page", `${target}`)
    query.set("per_page", `${perPage}`)
    return `<${request.baseUrl}${request.path}?${query}>; rel="${rel}"`
  }
  const links = [
    ...(page > 1 ? [linkTo(page - 1, "prev")] : []),
    ...(page < totalPages ? [linkTo(page + 1, "next")] : []),
    linkTo(1, "first"),
    linkTo(totalPages, "last"),
  ]

  return {
    status: 200,
    body: items.slice((page - 1) * perPage, page * perPage),
    headers: {
      Link: links.join(", "),
      "X-Total": `${items.length}`,
      "X-Total-Pages": `${totalPages}`,
      "X-Per-Page": `${perPage}`,
      "X-Page": `${page}`,
      "X-Next-Page": page < totalPages ? `${page + 1}` : "",
      "X-Prev-Page": page > 1 ? `${page - 1}` : "",
    },
  }
}

// `:id` は数値の id か、`/` を `%2F` にした full_path のどちらでも受ける。
function findNamespace(
  state: PlatformState,
  id: string,
  kind: Namespace["kind"],
): Namespace | undefined {
  for (const namespace of state.namespaces.values()) {
    if (namespace.kind !== kind) continue
    if (namespace.path === id || `${namespace.id}` === id) return namespace
  }
  return undefined
}

function findProject(state: PlatformState, id: string): Repository | undefined {
  for (const namespace of state.namespaces.values()) {
    for (const repository of namespace.repositories.values()) {
      if (
        `${repository.namespace}/${repository.name}` === id ||
        `${repository.id}` === id
      ) {
        return repository
      }
    }
  }
  return undefined
}

function listProjects(
  request: FakeRequest,
  state: PlatformState,
  namespace: Namespace | undefined,
  notFound: FakeResponse,
) {
  if (namespace === undefined) return notFound
  return paginate(
    request,
    [...namespace.repositories.values()].map((repository) =>
      projectJson(request, state, repository),
    ),
  )
}

function listMergeRequests(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
) {
  const wanted = request.query.get("state") ?? "all"
  const sourceBranch = request.query.get("source_branch")
  const targetBranch = request.query.get("target_branch")
  const mergeRequests = repository.changeRequests.filter(
    (mergeRequest) =>
      (wanted === "all" ||
        MERGE_REQUEST_STATES[mergeRequest.state] === wanted) &&
      (sourceBranch === null || mergeRequest.source === sourceBranch) &&
      (targetBranch === null || mergeRequest.target === targetBranch),
  )
  return paginate(
    request,
    mergeRequests.map((mergeRequest) =>
      mergeRequestJson(request, state, repository, mergeRequest),
    ),
  )
}

// 既定の並びは order_by=updated・sort=desc。軽量タグに更新日時は無いので、指すコミットの新しい順。
function listTags(request: FakeRequest, repository: Repository) {
  const tags = [...repository.tags.entries()].flatMap(([name, sha]) => {
    const commit = repository.commits.get(sha)
    return commit === undefined ? [] : [{ name, commit }]
  })
  tags.sort((a, b) =>
    a.commit.authoredAt === b.commit.authoredAt
      ? b.name.localeCompare(a.name)
      : b.commit.authoredAt.localeCompare(a.commit.authoredAt),
  )
  return paginate(
    request,
    tags.map(({ name, commit }) => tagJson(request, repository, name, commit)),
  )
}

// RepositoryCompareSchema。既定(straight=false)は merge-base からの比較で、`git log from..to` と同じ。
function compare(request: FakeRequest, repository: Repository): FakeResponse {
  const fromName = request.query.get("from")
  const toName = request.query.get("to")
  const from =
    fromName === null ? undefined : resolveRevision(repository, fromName)
  const to = toName === null ? undefined : resolveRevision(repository, toName)
  if (from === undefined || to === undefined) {
    return gitlabError(404, "404 Ref Not Found")
  }

  const { ahead } = compareCommits(repository, from, to)
  const commits = ahead.map((commit) => {
    const { message: _, ...condensed } = commitJson(request, repository, commit)
    return condensed
  })
  return {
    status: 200,
    body: {
      commit: commits.at(-1) ?? null,
      commits,
      diffs: [],
      compare_timeout: false,
      compare_same_ref: from.sha === to.sha,
      web_url: webUrl(
        request,
        `${repository.namespace}/${repository.name}/-/compare/${fromName}...${toName}`,
      ),
    },
  }
}

// 並びは名前の昇順。
function listBranches(request: FakeRequest, repository: Repository) {
  const branches = [...repository.branches.entries()].flatMap(([name, sha]) => {
    const commit = repository.commits.get(sha)
    return commit === undefined ? [] : [{ name, commit }]
  })
  branches.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return paginate(
    request,
    branches.map(({ name, commit }) =>
      branchJson(request, repository, name, commit),
    ),
  )
}

function showBranch(
  request: FakeRequest,
  repository: Repository,
  name: string,
): FakeResponse {
  const sha = repository.branches.get(name)
  const commit = sha === undefined ? undefined : repository.commits.get(sha)
  if (commit === undefined) return gitlabError(404, "404 Branch Not Found")
  return { status: 200, body: branchJson(request, repository, name, commit) }
}

// Gitbeaker はブランチの作成の引数を本文に、タグの作成の引数をクエリに載せる。どちらでも受ける。
function parameter(request: FakeRequest, name: string): string | undefined {
  const fromBody = isRecord(request.body) ? request.body[name] : undefined
  if (typeof fromBody === "string") return fromBody
  return request.query.get(name) ?? undefined
}

function create(
  request: FakeRequest,
  repository: Repository,
  kind: RefKind,
): FakeResponse {
  const nameKey = kind === "branch" ? "branch" : "tag_name"
  const name = parameter(request, nameKey)
  const refName = parameter(request, "ref")
  if (name === undefined || refName === undefined) {
    return gitlabError(400, `${nameKey} is missing, ref is missing`)
  }
  const target = resolveRevision(repository, refName)
  if (target === undefined) {
    return gitlabError(
      400,
      kind === "branch"
        ? `Invalid reference name: ${refName}`
        : `Target ${refName} is invalid`,
    )
  }

  const result = createRef(repository, kind, name, target.sha)
  switch (result.status) {
    case "read-only":
      return FORBIDDEN
    case "exists":
      return gitlabError(
        400,
        kind === "branch"
          ? "Branch already exists"
          : `Tag ${name} already exists`,
      )
    case "missing-commit":
      return gitlabError(400, `Target ${refName} is invalid`)
    case "created":
      return {
        status: 201,
        body:
          kind === "branch"
            ? branchJson(request, repository, name, result.commit)
            : tagJson(request, repository, name, result.commit),
      }
  }
}

// 下書きはタイトルの接頭辞で表す。保存するタイトルは接頭辞を除いた本体で、応答で付け直す。
const DRAFT_PREFIX = "Draft: "

function createMergeRequest(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
): FakeResponse {
  const source = parameter(request, "source_branch")
  const target = parameter(request, "target_branch")
  const title = parameter(request, "title")
  if (source === undefined || target === undefined || title === undefined) {
    return gitlabError(
      400,
      "source_branch is missing, target_branch is missing, title is missing",
    )
  }

  const draft = title.startsWith(DRAFT_PREFIX)
  const result = createChangeRequest(repository, {
    source,
    target,
    title: draft ? title.slice(DRAFT_PREFIX.length) : title,
    description: parameter(request, "description") ?? "",
    draft,
  })
  switch (result.status) {
    case "read-only":
      return FORBIDDEN
    case "missing-branch":
      return gitlabError(400, "source_branch or target_branch does not exist")
    case "exists":
      return gitlabError(
        409,
        "Another open merge request already exists for this source branch",
      )
    case "created":
      return {
        status: 201,
        body: mergeRequestJson(
          request,
          state,
          repository,
          result.changeRequest,
        ),
      }
  }
}

function editProject(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
): FakeResponse {
  const name = parameter(request, "default_branch")
  if (name === undefined) {
    return gitlabError(400, "default_branch is missing")
  }
  const result = setDefaultBranch(repository, name)
  switch (result.status) {
    case "read-only":
      return FORBIDDEN
    case "missing-branch":
      return gitlabError(400, "Failed to change the default branch")
    case "changed":
      return { status: 200, body: projectJson(request, state, repository) }
  }
}

// GitLab のパイプラインの状態の語。
const PIPELINE_STATUSES: Readonly<Record<CiRunSeedStatus, string>> = {
  queued: "pending",
  running: "running",
  success: "success",
  failed: "failed",
  canceled: "canceled",
}

// PipelineSchema
function pipelineJson(
  request: FakeRequest,
  repository: Repository,
  run: CiRun,
) {
  const sha = repository.branches.get(run.branch) ?? ""
  return {
    id: repository.id * 1000 + run.id,
    iid: run.id,
    project_id: repository.id,
    sha,
    ref: run.branch,
    status: PIPELINE_STATUSES[run.status],
    source: "api",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    web_url: webUrl(
      request,
      `${repository.namespace}/${repository.name}/-/pipelines/${repository.id * 1000 + run.id}`,
    ),
  }
}

function listPipelines(
  request: FakeRequest,
  repository: Repository,
): FakeResponse {
  const ref = request.query.get("ref")
  const runs = repository.ciRuns
    .filter((run) => ref === null || run.branch === ref)
    .reverse()
  return paginate(
    request,
    runs.map((run) => pipelineJson(request, repository, run)),
  )
}

// Gitbeaker はパイプラインの作成の引数を本文に載せる。`variables` は `{ key, value }` の配列。
function createPipeline(
  request: FakeRequest,
  repository: Repository,
): FakeResponse {
  const ref = parameter(request, "ref")
  if (ref === undefined) return gitlabError(400, "ref is missing")

  const inputs: Record<string, string> = {}
  const variables = isRecord(request.body) ? request.body.variables : undefined
  if (Array.isArray(variables)) {
    for (const variable of variables) {
      if (isRecord(variable) && typeof variable.key === "string") {
        inputs[variable.key] = String(variable.value)
      }
    }
  }

  const result = startCiRun(repository, {
    branch: ref,
    workflow: undefined,
    inputs,
  })
  switch (result.status) {
    case "read-only":
      return FORBIDDEN
    case "missing-branch":
      return gitlabError(400, "Reference not found")
    case "dispatch-disabled":
      return gitlabError(
        400,
        "Pipeline cannot be created: No stages / jobs for this pipeline.",
      )
    case "missing-workflow":
      return gitlabError(400, "Reference not found")
    case "started":
      return {
        status: 201,
        body: pipelineJson(request, repository, result.run),
      }
  }
}

function handleProject(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
  rest: readonly string[],
): FakeResponse | undefined {
  const [first, second, ...tail] = rest
  const { method } = request

  if (method === "GET" && first === undefined) {
    return { status: 200, body: projectJson(request, state, repository) }
  }
  if (method === "PUT" && first === undefined) {
    return editProject(request, state, repository)
  }
  if (method === "GET" && first === "merge_requests" && second === undefined) {
    return listMergeRequests(request, state, repository)
  }
  if (method === "POST" && first === "merge_requests" && second === undefined) {
    return createMergeRequest(request, state, repository)
  }
  if (method === "GET" && first === "pipelines" && second === undefined) {
    return listPipelines(request, repository)
  }
  if (method === "POST" && first === "pipeline" && second === undefined) {
    return createPipeline(request, repository)
  }
  if (first !== "repository") return undefined

  if (method === "GET" && second === "tags" && tail.length === 0) {
    return listTags(request, repository)
  }
  if (method === "POST" && second === "tags" && tail.length === 0) {
    return create(request, repository, "tag")
  }
  if (method === "GET" && second === "compare" && tail.length === 0) {
    return compare(request, repository)
  }
  if (method === "GET" && second === "branches" && tail.length === 0) {
    return listBranches(request, repository)
  }
  if (method === "GET" && second === "branches" && tail.length > 0) {
    return showBranch(request, repository, tail.join("/"))
  }
  if (method === "POST" && second === "branches" && tail.length === 0) {
    return create(request, repository, "branch")
  }
  return undefined
}

function handle(
  request: FakeRequest,
  state: PlatformState,
): FakeResponse | undefined {
  if (!request.path.startsWith(`${API_PREFIX}/`)) return undefined
  // Gitbeaker はパスの変数を `encodeURIComponent` するので、`acme-platform/billing-api` は
  // 1つの区切りで届く。区切ってから戻す。
  const segments = request.path
    .slice(API_PREFIX.length)
    .split("/")
    .slice(1)
    .map(decodeURIComponent)
  const [first, second, third, ...rest] = segments
  const { method } = request

  if (method === "GET" && first === "user" && second === undefined) {
    return { status: 200, body: currentUser(request, state) }
  }
  if (
    method === "GET" &&
    first === "personal_access_tokens" &&
    second === "self" &&
    third === undefined
  ) {
    return { status: 200, body: currentToken(state) }
  }
  if (method === "GET" && first === "namespaces" && second === undefined) {
    return paginate(
      request,
      [...state.namespaces.values()].map((namespace) =>
        namespaceJson(request, namespace),
      ),
    )
  }
  if (
    method === "GET" &&
    second !== undefined &&
    third === "projects" &&
    rest.length === 0
  ) {
    if (first === "groups") {
      return listProjects(
        request,
        state,
        findNamespace(state, second, "organization"),
        gitlabError(404, "404 Group Not Found"),
      )
    }
    if (first === "users") {
      return listProjects(
        request,
        state,
        findNamespace(state, second, "user"),
        gitlabError(404, "404 User Not Found"),
      )
    }
  }
  if (first === "projects" && second !== undefined) {
    const repository = findProject(state, second)
    if (repository === undefined) {
      return gitlabError(404, "404 Project Not Found")
    }
    return handleProject(request, state, repository, [
      ...(third === undefined ? [] : [third]),
      ...rest,
    ])
  }
  return undefined
}

/** GitLab 互換の REST の面。`<接頭辞>` を Gitbeaker の `host` に渡す(SDK が `/api/v4` を足す)。 */
export const gitlabSurface: Surface = {
  prefix: "/gitlab",
  authenticate: (headers) =>
    tokenOf(headers) === FAKE_PLATFORM_TOKEN
      ? undefined
      : gitlabError(401, "401 Unauthorized"),
  handle,
  notFound: () => NOT_FOUND,
  rateLimited: () => ({
    ...gitlabError(429, "Retry later"),
    headers: { "Retry-After": "60" },
  }),
}
