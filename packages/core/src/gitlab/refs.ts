import { Gitlab } from "@gitbeaker/rest"
import type { Branch, RefList, RepositoryRef, Tag } from "../domain/types"
import { REF_LIST_LIMIT, repositoryPath } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGitlabConnectionError } from "./errors"

const PER_PAGE = 100
// 上限を1件超えるかを見分けるのに要るページ数(1,001 件目まで届く最小のページ数)。
const MAX_PAGES = Math.ceil((REF_LIST_LIMIT + 1) / PER_PAGE)

function client(connection: Connection): InstanceType<typeof Gitlab> {
  return new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })
}

// BranchSchema は Record<string, unknown> を継承しているため、web_url の型が string に
// 絞られない。実行時に確かめてから使う。
function webUrlOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

function treeUrl(
  projectWebUrl: string | undefined,
  name: string,
): string | undefined {
  if (projectWebUrl === undefined) return undefined
  const path = name.split("/").map(encodeURIComponent).join("/")
  return `${projectWebUrl}/-/tree/${path}`
}

function limit<T extends Branch | Tag>(items: T[]): RefList<T> {
  return {
    refs: items.slice(0, REF_LIST_LIMIT),
    truncated: items.length > REF_LIST_LIMIT,
  }
}

/** GitLab のブランチの一覧を最大 1,000 件取得する。失敗は `ConnectionError` を投げる。 */
export async function listGitlabBranches(
  connection: Connection,
  repository: RepositoryRef,
): Promise<RefList<Branch>> {
  const gitlab = client(connection)
  const projectId = repositoryPath(repository)
  try {
    const [project, branches] = await Promise.all([
      gitlab.Projects.show(projectId),
      gitlab.Branches.all(projectId, {
        perPage: PER_PAGE,
        maxPages: MAX_PAGES,
      }),
    ])
    return limit(
      branches.map(
        (branch): Branch => ({
          name: branch.name,
          commitSha: branch.commit.id,
          webUrl:
            webUrlOf(branch.web_url) ??
            treeUrl(webUrlOf(project.web_url), branch.name),
        }),
      ),
    )
  } catch (error) {
    throw toGitlabConnectionError(error)
  }
}

/** GitLab のタグの一覧を最大 1,000 件取得する。失敗は `ConnectionError` を投げる。 */
export async function listAllGitlabTags(
  connection: Connection,
  repository: RepositoryRef,
): Promise<RefList<Tag>> {
  const gitlab = client(connection)
  const projectId = repositoryPath(repository)
  try {
    const [project, tags] = await Promise.all([
      gitlab.Projects.show(projectId),
      gitlab.Tags.all(projectId, { perPage: PER_PAGE, maxPages: MAX_PAGES }),
    ])
    return limit(
      tags.map(
        (tag): Tag => ({
          name: tag.name,
          commitSha: tag.commit.id,
          webUrl: treeUrl(webUrlOf(project.web_url), tag.name),
        }),
      ),
    )
  } catch (error) {
    throw toGitlabConnectionError(error)
  }
}
