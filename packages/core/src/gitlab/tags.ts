import { GitbeakerRequestError, Gitlab } from "@gitbeaker/rest"
import type { CreateTagRequest, RepositoryRef, Tag } from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection } from "../platform/adapter"
import type { BulkReport } from "../utils/bulk"
import { runBulk } from "../utils/bulk"
import { toGitlabConnectionError } from "./errors"

// 想定規模(10〜20リポジトリ、ADR-0002)であれば、1リポジトリのタグが1ページ(100件)に
// 収まるとみなし、ページングは実装しない。
const PER_PAGE = 100

/** GitLab のリポジトリ(プロジェクト)のタグ一覧を取得する。失敗は `ConnectionError` を投げる。 */
export async function listGitlabTags(
  connection: Connection,
  repository: RepositoryRef,
): Promise<Tag[]> {
  const client = new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })

  const tags = await client.Tags.all(repositoryPath(repository), {
    perPage: PER_PAGE,
  }).catch((error) => {
    throw toGitlabConnectionError(error)
  })

  return tags.map((tag) => ({
    name: tag.name,
    commitSha: tag.commit.id,
    // タグ一覧のレスポンスにタグのページの URL は含まれないため、取得できない扱いにする。
    webUrl: undefined,
  }))
}

/**
 * `tag` が指すコミットより後に、デフォルトブランチにコミットがあるかを調べる。
 *
 * タグ作成の対象ブランチ(実行時に選ぶ値)はこの関数の外側にしかないため、
 * repository と tag だけから判定できる比較対象としてデフォルトブランチを使う。対象ブランチが
 * デフォルトブランチと異なる場合、この結果は目安になる。1リポジトリあたり2リクエスト
 * (デフォルトブランチ名の取得+2点間のコミット比較)で済み、コミット一覧を取得し尽くす
 * 必要が無い。
 */
export async function hasGitlabCommitsSince(
  connection: Connection,
  repository: RepositoryRef,
  tag: Tag,
  ref: string,
): Promise<boolean> {
  const client = new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })

  const comparison = await client.Repositories.compare(
    repositoryPath(repository),
    tag.commitSha,
    ref,
  ).catch((error) => {
    throw toGitlabConnectionError(error)
  })

  return (comparison.commits?.length ?? 0) > 0
}

function isNotFound(error: unknown): boolean {
  return (
    error instanceof GitbeakerRequestError &&
    error.cause?.response.status === 404
  )
}

// runBulk() の1件の失敗として reasonOf() が Error.message をそのまま使うため、
// 対象ブランチが無いことをこのメッセージで表す。
function missingBranchError(ref: string): Error {
  return new Error(`対象ブランチがありません: ${ref}`)
}

async function performCreateGitlabTag(
  client: InstanceType<typeof Gitlab>,
  repository: RepositoryRef,
  name: string,
  ref: string,
): Promise<Tag> {
  const projectId = repositoryPath(repository)

  // Tags.create() は ref を渡すだけでその最新コミットにタグを打てるが、ref が無いリポジトリでも
  // そのまま呼ぶと書き込みエンドポイントに到達してしまう。事前に Branches.show() で存在を
  // 確かめ、無ければ呼ばずに終える(「対象ブランチが無いリポジトリではタグ作成を実行しない」)。
  await client.Branches.show(projectId, ref).catch((error) => {
    if (isNotFound(error)) throw missingBranchError(ref)
    throw toGitlabConnectionError(error)
  })

  // 軽量タグは message を渡さないことで作れる(`docs/glossary.md`「軽量タグ」)。
  const created = await client.Tags.create(projectId, name, ref).catch(
    (error) => {
      throw toGitlabConnectionError(error)
    },
  )

  return {
    name: created.name,
    commitSha: created.commit.id,
    // タグ作成のレスポンスにタグのページの URL は含まれないため、取得できない扱いにする。
    webUrl: undefined,
  }
}

/**
 * 軽量タグを作る。`ref` はブランチ名で、その最新コミットに付く。対象ブランチが無い
 * リポジトリでは作成を実行しない(失敗として返る)。
 */
export async function createGitlabTag(
  connection: Connection,
  repository: RepositoryRef,
  name: string,
  ref: string,
): Promise<Tag> {
  const client = new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })

  return performCreateGitlabTag(client, repository, name, ref)
}

/**
 * 複数リポジトリに軽量タグを作成する。1件の失敗(対象ブランチが無い場合を含む)で
 * 全体を止めず、`BulkReport.outcomes` の `rejected` として残す。
 */
export async function createGitlabTags(
  connection: Connection,
  ref: string,
  requests: readonly CreateTagRequest[],
): Promise<BulkReport<Tag>> {
  const client = new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })

  // runBulk() の operation は RepositoryRef しか受け取らないため、依頼ごとのタグ名を
  // ここで名前引きできるようにしておく。
  const names = new Map(
    requests.map((request) => [request.repository.name, request.name]),
  )
  const repositories: RepositoryRef[] = requests.map(
    (request) => request.repository,
  )

  return runBulk(repositories, async (repository) => {
    const name = names.get(repository.name)
    if (name === undefined) {
      throw new Error(`作成するタグ名が指定されていません: ${repository.name}`)
    }
    return performCreateGitlabTag(client, repository, name, ref)
  })
}
