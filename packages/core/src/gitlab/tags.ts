import type { Gitlab, TagSchema } from "@gitbeaker/rest"
import type { DatedTag, RepositoryRef, Tag } from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { gitlabClient } from "./client"
import {
  gitlabStatusOf,
  toGitlabConnectionError,
  toGitlabCreateError,
} from "./errors"
import { treeUrl, webUrlOf } from "./links"

// 想定規模(10〜20リポジトリ、ADR-0002)であれば、1リポジトリのタグが1ページ(100件)に
// 収まるとみなし、ページングは実装しない。
const PER_PAGE = 100

async function fetchGitlabTags(
  connection: Connection,
  repository: RepositoryRef,
): Promise<{ tags: TagSchema[]; projectUrl: string | undefined }> {
  const client = gitlabClient(connection)

  const projectId = repositoryPath(repository)
  const [tags, project] = await Promise.all([
    client.Tags.all(projectId, { perPage: PER_PAGE }),
    client.Projects.show(projectId),
  ]).catch((error) => {
    throw toGitlabConnectionError(error)
  })

  return { tags, projectUrl: webUrlOf(project.web_url) }
}

function toTag(tag: TagSchema, projectUrl: string | undefined): Tag {
  return {
    name: tag.name,
    commitSha: tag.commit.id,
    webUrl: treeUrl(projectUrl, tag.name),
  }
}

/** GitLab のリポジトリ(プロジェクト)のタグ一覧を取得する。失敗は `ConnectionError` を投げる。 */
export async function listGitlabTags(
  connection: Connection,
  repository: RepositoryRef,
): Promise<Tag[]> {
  const { tags, projectUrl } = await fetchGitlabTags(connection, repository)

  return tags.map((tag) => toTag(tag, projectUrl))
}

/**
 * 名前に `text` を含む(大文字と小文字を区別する)タグを、指すコミットの日時を付けて返す。
 * 対象は `listGitlabTags` と同じ先頭100件。失敗は `ConnectionError` を投げる。
 */
export async function listGitlabTagsContaining(
  connection: Connection,
  repository: RepositoryRef,
  text: string,
): Promise<DatedTag[]> {
  const { tags, projectUrl } = await fetchGitlabTags(connection, repository)

  // API の `search` は `^`・`$` を特別に読み、大文字と小文字の扱いも揃わないため、取得してから絞る。
  return tags
    .filter((tag) => tag.name.includes(text))
    .map((tag) => ({
      ...toTag(tag, projectUrl),
      committedAt: tag.commit.committed_date ?? tag.commit.created_at,
    }))
}

/**
 * `tag` が指すコミットより後に、`ref`(タグを打つ対象ブランチ)にコミットがあるかを調べる。
 *
 * 比較するのは常に対象ブランチで、デフォルトブランチではない(対象ブランチの最新コミットに
 * タグを打つため)。2点間の比較1リクエストで済み、コミット一覧を取得し尽くす必要が無い。
 */
export async function hasGitlabCommitsSince(
  connection: Connection,
  repository: RepositoryRef,
  tag: Tag,
  ref: string,
): Promise<boolean> {
  const client = gitlabClient(connection)

  const comparison = await client.Repositories.compare(
    repositoryPath(repository),
    tag.commitSha,
    ref,
  ).catch((error) => {
    throw toGitlabConnectionError(error)
  })

  return (comparison.commits?.length ?? 0) > 0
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
    if (gitlabStatusOf(error) === 404) throw missingBranchError(ref)
    throw toGitlabConnectionError(error)
  })

  // 軽量タグは message を渡さないことで作れる(`docs/glossary.md`「軽量タグ」)。
  const [created, project] = await Promise.all([
    client.Tags.create(projectId, name, ref).catch((error) => {
      throw toGitlabCreateError(error, "タグ", name)
    }),
    client.Projects.show(projectId).catch((error) => {
      throw toGitlabConnectionError(error)
    }),
  ])

  return {
    name: created.name,
    commitSha: created.commit.id,
    webUrl: treeUrl(webUrlOf(project.web_url), created.name),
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
  const client = gitlabClient(connection)

  return performCreateGitlabTag(client, repository, name, ref)
}
