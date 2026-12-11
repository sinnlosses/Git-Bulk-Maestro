import { Gitlab } from "@gitbeaker/rest"
import type {
  Namespace,
  RepositoryRef,
  RepositorySummary,
} from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection } from "../platform/adapter"
import type { BulkReport } from "../utils/bulk"
import { runBulk } from "../utils/bulk"
import { toGitlabConnectionError } from "./errors"
import { webUrlOf } from "./links"

// 想定規模(10〜20リポジトリ、ADR-0002)であれば、1ページ(100件)で足りるとみなし、
// ページングは実装しない。`Groups.allProjects()` / `MergeRequests.all()` 自体は
// gitbeaker が内部で自動的に複数ページを取りに行く作りだが、それは呼び出し側で
// 手を加えていないライブラリの既定動作であり、こちらでページング処理を書くわけではない
// (`listGitlabNamespaces` の `Namespaces.all()` と同じ扱い)。
const PER_PAGE = 100

/**
 * GitLab のリポジトリ(プロジェクト)一覧を取得する。デフォルトブランチと、オープンかつ
 * 下書きでない Merge Request の件数を1行ずつ持つ。1リポジトリの取得に失敗しても他の行は
 * 返る(`BulkReport.outcomes` の `rejected` として残る)。
 */
export async function listGitlabRepositories(
  connection: Connection,
  namespace: Namespace,
): Promise<BulkReport<RepositorySummary>> {
  const client = new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })

  // サブグループの再帰的な展開はしない(includeSubgroups を渡さない)。
  const projects = await (namespace.kind === "user"
    ? client.Users.allProjects(namespace.path, { perPage: PER_PAGE })
    : client.Groups.allProjects(namespace.path, { perPage: PER_PAGE })
  ).catch((error) => {
    throw toGitlabConnectionError(error)
  })

  // runBulk() の operation は RepositoryRef しか受け取らないため、一覧取得の時点で
  // 分かっているデフォルトブランチをここで名前引きできるようにしておく(取り直さない)。
  const defaultBranches = new Map(
    projects.map((project) => [project.path, project.default_branch]),
  )

  const webUrls = new Map(
    projects.map((project) => [project.path, webUrlOf(project.web_url)]),
  )

  const refs: RepositoryRef[] = projects.map((project) => ({
    namespace: namespace.path,
    name: project.path,
  }))

  return runBulk(refs, async (ref) => {
    const defaultBranch = defaultBranches.get(ref.name)
    // ProjectSchema の default_branch は必須(型上 undefined にならない)。Map.get() の
    // 型が `| undefined` になるだけなので、来た場合はこの行だけ失敗にする。
    if (defaultBranch === undefined) {
      throw new Error(`デフォルトブランチを取得できません: ${ref.name}`)
    }

    const mergeRequests = await client.MergeRequests.all({
      projectId: repositoryPath(ref),
      state: "opened",
      perPage: PER_PAGE,
    }).catch((error) => {
      throw toGitlabConnectionError(error)
    })

    // 下書きは draft(現行)と work_in_progress(旧称のWIP)の両方で表れうるため両方見る。
    const openChangeRequestCount = mergeRequests.filter(
      (mergeRequest) => !mergeRequest.draft && !mergeRequest.work_in_progress,
    ).length

    return {
      repository: ref,
      defaultBranch,
      webUrl: webUrls.get(ref.name),
      openChangeRequestCount,
    }
  })
}
