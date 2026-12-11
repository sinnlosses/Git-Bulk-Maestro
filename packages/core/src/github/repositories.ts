import { Octokit } from "@octokit/rest"
import type {
  Namespace,
  RepositoryRef,
  RepositorySummary,
} from "../domain/types"
import type { Connection } from "../platform/adapter"
import type { BulkReport } from "../utils/bulk"
import { runBulk } from "../utils/bulk"
import { toGithubConnectionError } from "./errors"

// 想定規模(10〜20リポジトリ、ADR-0002)であれば、1リポジトリのオープンな Pull Request が
// 1ページ(最大100件)に収まるとみなし、ページングは実装しない。
const PER_PAGE = 100

/**
 * GitHub のリポジトリ一覧を取得する。デフォルトブランチと、オープンかつ下書きでない
 * Pull Request の件数を1行ずつ持つ。1リポジトリの取得に失敗しても他の行は返る
 * (`BulkReport.outcomes` の `rejected` として残る)。
 */
export async function listGithubRepositories(
  connection: Connection,
  namespace: Namespace,
): Promise<BulkReport<RepositorySummary>> {
  const client = new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
  })

  // "自分のユーザー" Namespace は常に認証済みユーザー自身を指す(listGithubNamespaces
  // 参照)。/users/{username}/repos は公開リポジトリしか返さないため使わず、
  // /user/repos を type: "owner" で絞って非公開リポジトリも含める。
  const repositories = await (namespace.kind === "user"
    ? client.rest.repos.listForAuthenticatedUser({
        type: "owner",
        per_page: PER_PAGE,
      })
    : client.rest.repos.listForOrg({
        org: namespace.path,
        per_page: PER_PAGE,
      })
  ).catch((error) => {
    throw toGithubConnectionError(error)
  })

  // runBulk() の operation は RepositoryRef しか受け取らないため、一覧取得の時点で
  // 分かっているデフォルトブランチをここで名前引きできるようにしておく(取り直さない)。
  const defaultBranches = new Map(
    repositories.data.map((repository) => [
      repository.name,
      repository.default_branch,
    ]),
  )

  const webUrls = new Map(
    repositories.data.map((repository) => [
      repository.name,
      repository.html_url,
    ]),
  )

  const refs: RepositoryRef[] = repositories.data.map((repository) => ({
    namespace: namespace.path,
    name: repository.name,
  }))

  return runBulk(refs, async (ref) => {
    const defaultBranch = defaultBranches.get(ref.name)
    // 一覧のレスポンス型上 default_branch は省略可能(空リポジトリなど)。
    // 欠けている行はダッシュボードに出す情報が揃わないため、この行だけ失敗にする。
    if (defaultBranch === undefined) {
      throw new Error(`デフォルトブランチを取得できません: ${ref.name}`)
    }

    const pulls = await client.rest.pulls
      .list({
        owner: namespace.path,
        repo: ref.name,
        state: "open",
        per_page: PER_PAGE,
      })
      .catch((error) => {
        throw toGithubConnectionError(error)
      })

    // draft は省略されることがあり、その場合は下書きではない(古いAPIの既定)。
    const openChangeRequestCount = pulls.data.filter(
      (pull) => pull.draft !== true,
    ).length

    return {
      repository: ref,
      defaultBranch,
      webUrl: webUrls.get(ref.name),
      openChangeRequestCount,
    }
  })
}
