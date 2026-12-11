import type { IncomingHttpHeaders } from "node:http"
import {
  type FakeRequest,
  type FakeResponse,
  isRecord,
  positiveInteger,
  type Surface,
} from "./http"
import {
  type ChangeRequest,
  type Commit,
  compareCommits,
  createChangeRequest,
  createRef,
  findRepository,
  type Namespace,
  type PlatformState,
  type Repository,
  resolveRevision,
  setDefaultBranch,
} from "./state"
import { FAKE_PLATFORM_TOKEN } from "./token"

// 応答の欄は @octokit/openapi-types の components["schemas"] の同名のスキーマから、アダプタが読む
// 欄と必須の欄を拾っている。スキーマ名は各関数の上に書く。

const DOCUMENTATION_URL = "https://docs.github.com/rest"

// classic PAT が `X-OAuth-Scopes` に返すスコープ。fine-grained PAT はこのヘッダを返さない。
const TOKEN_SCOPES = "repo, read:org"
const TOKEN_EXPIRATION = "2027-12-31 00:00:00 UTC"

function githubError(status: number, message: string): FakeResponse {
  return {
    status,
    body: {
      message,
      documentation_url: DOCUMENTATION_URL,
      status: `${status}`,
    },
  }
}

const NOT_FOUND = githubError(404, "Not Found")

// @octokit/auth-token は PAT を `token <値>`、JWT の形の値を `bearer <値>` で送る。
function tokenOf(headers: IncomingHttpHeaders): string | undefined {
  const match = /^(?:token|bearer)\s+(.+)$/i.exec(headers.authorization ?? "")
  return match?.[1]
}

function nodeId(kind: string, id: number | string): string {
  return Buffer.from(`${kind}:${id}`).toString("base64")
}

interface Urls {
  api: string
  html: string
}

function repositoryUrls(request: FakeRequest, repository: Repository): Urls {
  const path = `${repository.namespace}/${repository.name}`
  return {
    api: `${request.baseUrl}/repos/${path}`,
    html: `${request.baseUrl}/${path}`,
  }
}

// simple-user
function simpleUser(request: FakeRequest, state: PlatformState) {
  const { id, username } = state.user
  return {
    login: username,
    id,
    node_id: nodeId("User", id),
    avatar_url: "",
    gravatar_id: null,
    url: `${request.baseUrl}/users/${username}`,
    html_url: `${request.baseUrl}/${username}`,
    type: "User",
    site_admin: false,
  }
}

// private-user
function authenticatedUser(request: FakeRequest, state: PlatformState) {
  return {
    ...simpleUser(request, state),
    name: state.user.name,
    email: null,
    public_repos: state.namespaces.get(state.user.username)?.repositories.size,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  }
}

// organization-simple
function organizationSimple(request: FakeRequest, namespace: Namespace) {
  const url = `${request.baseUrl}/orgs/${namespace.path}`
  return {
    login: namespace.path,
    id: namespace.id,
    node_id: nodeId("Organization", namespace.id),
    url,
    repos_url: `${url}/repos`,
    events_url: `${url}/events`,
    hooks_url: `${url}/hooks`,
    issues_url: `${url}/issues`,
    members_url: `${url}/members{/member}`,
    public_members_url: `${url}/public_members{/member}`,
    avatar_url: "",
    description: null,
  }
}

function owner(request: FakeRequest, state: PlatformState, path: string) {
  const namespace = state.namespaces.get(path)
  if (namespace === undefined || namespace.kind === "user") {
    return simpleUser(request, state)
  }
  return {
    ...organizationSimple(request, namespace),
    html_url: `${request.baseUrl}/${namespace.path}`,
    type: "Organization",
    site_admin: false,
  }
}

// minimal-repository
function repositoryJson(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
) {
  const urls = repositoryUrls(request, repository)
  return {
    id: repository.id,
    node_id: nodeId("Repository", repository.id),
    name: repository.name,
    full_name: `${repository.namespace}/${repository.name}`,
    owner: owner(request, state, repository.namespace),
    private: false,
    visibility: "public",
    html_url: urls.html,
    description: null,
    fork: false,
    url: urls.api,
    archived: false,
    disabled: false,
    default_branch: repository.defaultBranch,
    permissions: {
      admin: false,
      maintain: false,
      push: !repository.readOnly,
      triage: true,
      pull: true,
    },
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    pushed_at: "2026-01-01T00:00:00Z",
  }
}

// commit
function commitJson(urls: Urls, commit: Commit) {
  const signature = {
    name: "Demo User",
    email: "demo-user@example.com",
    date: commit.authoredAt,
  }
  return {
    sha: commit.sha,
    node_id: nodeId("Commit", commit.sha),
    url: `${urls.api}/commits/${commit.sha}`,
    html_url: `${urls.html}/commit/${commit.sha}`,
    comments_url: `${urls.api}/commits/${commit.sha}/comments`,
    commit: {
      url: `${urls.api}/git/commits/${commit.sha}`,
      author: signature,
      committer: signature,
      message: commit.message,
      comment_count: 0,
      tree: { sha: commit.sha, url: `${urls.api}/git/trees/${commit.sha}` },
    },
    author: null,
    committer: null,
    parents:
      commit.parentSha === undefined
        ? []
        : [
            {
              sha: commit.parentSha,
              url: `${urls.api}/commits/${commit.parentSha}`,
              html_url: `${urls.html}/commit/${commit.parentSha}`,
            },
          ],
  }
}

// pull-request-simple
function pullJson(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
  pull: ChangeRequest,
) {
  const urls = repositoryUrls(request, repository)
  return {
    id: repository.id * 1000 + pull.number,
    node_id: nodeId("PullRequest", `${repository.id}-${pull.number}`),
    number: pull.number,
    url: `${urls.api}/pulls/${pull.number}`,
    html_url: `${urls.html}/pull/${pull.number}`,
    state: pull.state === "open" ? "open" : "closed",
    locked: false,
    title: pull.title,
    user: simpleUser(request, state),
    body: pull.description === "" ? null : pull.description,
    head: { label: `${repository.namespace}:${pull.source}`, ref: pull.source },
    base: { label: `${repository.namespace}:${pull.target}`, ref: pull.target },
    draft: pull.draft,
    merged_at: pull.state === "merged" ? "2026-01-02T00:00:00Z" : null,
    closed_at: pull.state === "open" ? null : "2026-01-02T00:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  }
}

const DEFAULT_PER_PAGE = 30
const MAX_PER_PAGE = 100

/** `page`・`per_page` で切り出し、GitHub と同じ形の `Link` ヘッダを付ける。 */
function paginate(request: FakeRequest, items: readonly unknown[]) {
  const perPage = Math.min(
    positiveInteger(request.query.get("per_page"), DEFAULT_PER_PAGE),
    MAX_PER_PAGE,
  )
  const page = positiveInteger(request.query.get("page"), 1)
  const lastPage = Math.max(1, Math.ceil(items.length / perPage))

  const linkTo = (target: number, rel: string) => {
    const query = new URLSearchParams(request.query)
    query.set("page", `${target}`)
    query.set("per_page", `${perPage}`)
    return `<${request.baseUrl}${request.path}?${query}>; rel="${rel}"`
  }
  const links = [
    ...(page > 1 ? [linkTo(page - 1, "prev"), linkTo(1, "first")] : []),
    ...(page < lastPage
      ? [linkTo(page + 1, "next"), linkTo(lastPage, "last")]
      : []),
  ]

  return {
    status: 200,
    body: items.slice((page - 1) * perPage, page * perPage),
    headers: links.length > 0 ? { Link: links.join(", ") } : undefined,
  }
}

function listOrganizations(request: FakeRequest, state: PlatformState) {
  const organizations = [...state.namespaces.values()].filter(
    (namespace) => namespace.kind === "organization",
  )
  return paginate(
    request,
    organizations.map((namespace) => organizationSimple(request, namespace)),
  )
}

// `type` は owner(自分の所有)だけを区別し、ほかの値は所属 Organization のものも含める。
function listOwnRepositories(request: FakeRequest, state: PlatformState) {
  const namespaces = [...state.namespaces.values()].filter(
    (namespace) =>
      request.query.get("type") !== "owner" || namespace.kind === "user",
  )
  return paginate(
    request,
    namespaces.flatMap((namespace) =>
      [...namespace.repositories.values()].map((repository) =>
        repositoryJson(request, state, repository),
      ),
    ),
  )
}

function listOrganizationRepositories(
  request: FakeRequest,
  state: PlatformState,
  org: string,
) {
  const namespace = state.namespaces.get(org)
  if (namespace === undefined || namespace.kind !== "organization") {
    return NOT_FOUND
  }
  return paginate(
    request,
    [...namespace.repositories.values()].map((repository) =>
      repositoryJson(request, state, repository),
    ),
  )
}

function listPulls(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
) {
  const wanted = request.query.get("state") ?? "open"
  // `head` は `<owner>:<ブランチ名>` の形。`base` はブランチ名。
  const head = request.query.get("head")
  const base = request.query.get("base")
  const pulls = repository.changeRequests.filter(
    (pull) =>
      (wanted === "all" ||
        (wanted === "open" ? pull.state === "open" : pull.state !== "open")) &&
      (head === null || `${repository.namespace}:${pull.source}` === head) &&
      (base === null || pull.target === base),
  )
  return paginate(
    request,
    pulls.map((pull) => pullJson(request, state, repository, pull)),
  )
}

function createPull(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
): FakeResponse {
  const body = request.body
  if (
    !isRecord(body) ||
    typeof body.title !== "string" ||
    typeof body.head !== "string" ||
    typeof body.base !== "string"
  ) {
    return githubError(422, "Validation Failed")
  }

  const result = createChangeRequest(repository, {
    source: body.head,
    target: body.base,
    title: body.title,
    description: typeof body.body === "string" ? body.body : "",
    draft: body.draft === true,
  })
  switch (result.status) {
    case "read-only":
      return githubError(
        403,
        "Resource not accessible by personal access token",
      )
    case "missing-branch":
      return githubError(
        422,
        "Validation Failed: head or base branch does not exist",
      )
    case "exists":
      return githubError(
        422,
        `A pull request already exists for ${repository.namespace}:${body.head}.`,
      )
    case "created":
      return {
        status: 201,
        body: pullJson(request, state, repository, result.changeRequest),
      }
  }
}

// tag。並びは名前の降順(GitHub は作成順ではなく ref の名前の逆順で返す)。
function listTags(request: FakeRequest, repository: Repository) {
  const urls = repositoryUrls(request, repository)
  const tags = [...repository.tags.entries()].sort(([a], [b]) =>
    a < b ? 1 : a > b ? -1 : 0,
  )
  return paginate(
    request,
    tags.map(([name, sha]) => ({
      name,
      commit: { sha, url: `${urls.api}/commits/${sha}` },
      zipball_url: `${urls.api}/zipball/refs/tags/${name}`,
      tarball_url: `${urls.api}/tarball/refs/tags/${name}`,
      node_id: nodeId("Ref", `${repository.id}-tags-${name}`),
    })),
  )
}

// commit-comparison
function compare(
  request: FakeRequest,
  repository: Repository,
  basehead: string,
): FakeResponse {
  const [baseName, headName, ...rest] = basehead.split("...")
  if (baseName === undefined || headName === undefined || rest.length > 0) {
    return NOT_FOUND
  }
  const base = resolveRevision(repository, baseName)
  const head = resolveRevision(repository, headName)
  if (base === undefined || head === undefined) {
    return githubError(
      404,
      `No commit found for SHA: ${base ? headName : baseName}`,
    )
  }

  const urls = repositoryUrls(request, repository)
  const { ahead, behind, mergeBase } = compareCommits(repository, base, head)
  const status =
    ahead.length > 0 && behind.length > 0
      ? "diverged"
      : ahead.length > 0
        ? "ahead"
        : behind.length > 0
          ? "behind"
          : "identical"

  return {
    status: 200,
    body: {
      url: `${urls.api}/compare/${basehead}`,
      html_url: `${urls.html}/compare/${basehead}`,
      permalink_url: `${urls.html}/compare/${base.sha}...${head.sha}`,
      diff_url: `${urls.html}/compare/${basehead}.diff`,
      patch_url: `${urls.html}/compare/${basehead}.patch`,
      base_commit: commitJson(urls, base),
      merge_base_commit: commitJson(urls, mergeBase ?? base),
      status,
      ahead_by: ahead.length,
      behind_by: behind.length,
      total_commits: ahead.length,
      commits: ahead.map((commit) => commitJson(urls, commit)),
      files: [],
    },
  }
}

// branch-with-protection
function getBranch(
  request: FakeRequest,
  repository: Repository,
  name: string,
): FakeResponse {
  const sha = repository.branches.get(name)
  const commit = sha === undefined ? undefined : repository.commits.get(sha)
  if (commit === undefined) return githubError(404, "Branch not found")

  const urls = repositoryUrls(request, repository)
  const self = `${urls.api}/branches/${encodeURIComponent(name)}`
  return {
    status: 200,
    body: {
      name,
      commit: commitJson(urls, commit),
      _links: { self, html: `${urls.html}/tree/${name}` },
      protected: false,
      protection: { enabled: false },
      protection_url: `${self}/protection`,
    },
  }
}

// git-ref
function createGitRef(
  request: FakeRequest,
  repository: Repository,
): FakeResponse {
  const body = request.body
  if (
    !isRecord(body) ||
    typeof body.ref !== "string" ||
    typeof body.sha !== "string"
  ) {
    return githubError(422, "Invalid request.")
  }
  const match = /^refs\/(heads|tags)\/(.+)$/.exec(body.ref)
  const kind = match?.[1] === "heads" ? "branch" : "tag"
  const name = match?.[2]
  if (name === undefined) {
    return githubError(422, "Reference name is invalid")
  }

  const result = createRef(repository, kind, name, body.sha)
  switch (result.status) {
    case "read-only":
      return githubError(
        403,
        "Resource not accessible by personal access token",
      )
    case "exists":
      return githubError(422, "Reference already exists")
    case "missing-commit":
      return githubError(422, "Object does not exist")
    case "created": {
      const urls = repositoryUrls(request, repository)
      return {
        status: 201,
        body: {
          ref: body.ref,
          node_id: nodeId("Ref", `${repository.id}-${body.ref}`),
          url: `${urls.api}/git/${body.ref}`,
          object: {
            type: "commit",
            sha: result.commit.sha,
            url: `${urls.api}/git/commits/${result.commit.sha}`,
          },
        },
      }
    }
  }
}

function updateRepository(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
): FakeResponse {
  const body = request.body
  if (!isRecord(body) || typeof body.default_branch !== "string") {
    return githubError(422, "Invalid request.")
  }
  const result = setDefaultBranch(repository, body.default_branch)
  switch (result.status) {
    case "read-only":
      return githubError(
        403,
        "Resource not accessible by personal access token",
      )
    case "missing-branch":
      return githubError(422, "Validation Failed: Cannot set default branch")
    case "changed":
      return {
        status: 200,
        body: repositoryJson(request, state, repository),
      }
  }
}

function handleRepository(
  request: FakeRequest,
  state: PlatformState,
  repository: Repository,
  rest: readonly string[],
): FakeResponse | undefined {
  const [resource, ...tail] = rest
  if (request.method === "PATCH" && resource === undefined) {
    return updateRepository(request, state, repository)
  }
  if (request.method === "GET" && resource === "pulls" && tail.length === 0) {
    return listPulls(request, state, repository)
  }
  if (request.method === "POST" && resource === "pulls" && tail.length === 0) {
    return createPull(request, state, repository)
  }
  if (request.method === "GET" && resource === "tags" && tail.length === 0) {
    return listTags(request, repository)
  }
  if (request.method === "GET" && resource === "compare" && tail.length > 0) {
    return compare(request, repository, tail.join("/"))
  }
  if (request.method === "GET" && resource === "branches" && tail.length > 0) {
    return getBranch(request, repository, tail.join("/"))
  }
  if (
    request.method === "POST" &&
    resource === "git" &&
    tail.length === 1 &&
    tail[0] === "refs"
  ) {
    return createGitRef(request, repository)
  }
  return undefined
}

function handle(
  request: FakeRequest,
  state: PlatformState,
): FakeResponse | undefined {
  // Octokit はパスの変数を `encodeURIComponent` するので、`release/2026-07` は1つの区切りで届く。
  // 区切ってから戻す。
  const segments = request.path.split("/").slice(1).map(decodeURIComponent)
  const [first, second, third, ...rest] = segments

  if (request.method === "GET" && first === "user" && second === undefined) {
    return {
      status: 200,
      body: authenticatedUser(request, state),
      headers: {
        "X-OAuth-Scopes": TOKEN_SCOPES,
        "GitHub-Authentication-Token-Expiration": TOKEN_EXPIRATION,
      },
    }
  }
  if (request.method === "GET" && first === "user" && third === undefined) {
    if (second === "orgs") return listOrganizations(request, state)
    if (second === "repos") return listOwnRepositories(request, state)
  }
  if (
    request.method === "GET" &&
    first === "orgs" &&
    second !== undefined &&
    third === "repos" &&
    rest.length === 0
  ) {
    return listOrganizationRepositories(request, state, second)
  }
  if (first === "repos" && second !== undefined && third !== undefined) {
    const repository = findRepository(state, second, third)
    if (repository === undefined) return NOT_FOUND
    return handleRepository(request, state, repository, rest)
  }
  return undefined
}

/** GitHub 互換の REST の面。`<接頭辞>` を Octokit の `baseUrl` に渡す。 */
export const githubSurface: Surface = {
  prefix: "/github",
  authenticate: (headers) => {
    const token = tokenOf(headers)
    if (token === undefined) {
      return githubError(401, "Requires authentication")
    }
    if (token !== FAKE_PLATFORM_TOKEN) {
      return githubError(401, "Bad credentials")
    }
    return undefined
  },
  handle,
  notFound: () => NOT_FOUND,
}
