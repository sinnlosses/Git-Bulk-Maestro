import type { Octokit } from "@octokit/rest"
import type { DatedTag, RepositoryRef, Tag } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { githubClient } from "./client"
import {
  githubStatusOf,
  toGithubConnectionError,
  toGithubCreateError,
} from "./errors"
import { repositoryUrl, treeUrl } from "./links"

// 想定規模(10〜20リポジトリ、ADR-0002)であれば、1リポジトリのタグが1ページ(最大100件)に
// 収まるとみなし、ページングは実装しない。
const PER_PAGE = 100

/** GitHub のリポジトリのタグ一覧を取得する。失敗は `ConnectionError` を投げる。 */
export async function listGithubTags(
  connection: Connection,
  repository: RepositoryRef,
): Promise<Tag[]> {
  const client = githubClient(connection)

  const [tags, url] = await Promise.all([
    client.rest.repos.listTags({
      owner: repository.namespace,
      repo: repository.name,
      per_page: PER_PAGE,
    }),
    repositoryUrl(client, repository),
  ]).catch((error) => {
    throw toGithubConnectionError(error)
  })

  return tags.data.map((tag) => ({
    name: tag.name,
    commitSha: tag.commit.sha,
    webUrl: treeUrl(url, tag.name),
  }))
}

/**
 * 名前に `text` を含む(大文字と小文字を区別する)タグを、指すコミットの日時を付けて返す。
 * 対象は `listGithubTags` と同じ先頭100件。失敗は `ConnectionError` を投げる。
 */
export async function listGithubTagsContaining(
  connection: Connection,
  repository: RepositoryRef,
  text: string,
): Promise<DatedTag[]> {
  const client = githubClient(connection)
  const tags = await listGithubTags(connection, repository)

  // タグ一覧の応答に日時が無いため、一致したタグのコミットを1件ずつ引く。
  return Promise.all(
    tags
      .filter((tag) => tag.name.includes(text))
      .map(async (tag) => {
        const commit = await client.rest.git
          .getCommit({
            owner: repository.namespace,
            repo: repository.name,
            commit_sha: tag.commitSha,
          })
          .catch((error) => {
            throw toGithubConnectionError(error)
          })
        return { ...tag, committedAt: commit.data.committer.date }
      }),
  )
}

/**
 * `tag` が指すコミットより後に、`ref`(タグを打つ対象ブランチ)にコミットがあるかを調べる。
 *
 * 比較するのは常に対象ブランチで、デフォルトブランチではない(対象ブランチの最新コミットに
 * タグを打つため、そことの差分でなければ「差分がない」の意味が変わってしまう)。2点間の
 * 比較1リクエストで済み、コミット一覧を取得し尽くす必要が無い。
 */
export async function hasGithubCommitsSince(
  connection: Connection,
  repository: RepositoryRef,
  tag: Tag,
  ref: string,
): Promise<boolean> {
  const client = githubClient(connection)

  const comparison = await client.rest.repos
    .compareCommits({
      owner: repository.namespace,
      repo: repository.name,
      base: tag.commitSha,
      head: ref,
    })
    .catch((error) => {
      throw toGithubConnectionError(error)
    })

  return comparison.data.ahead_by > 0
}

// runBulk() の1件の失敗として reasonOf() が Error.message をそのまま使うため、
// 対象ブランチが無いことをこのメッセージで表す。
function missingBranchError(ref: string): Error {
  return new Error(`対象ブランチがありません: ${ref}`)
}

async function performCreateGithubTag(
  client: Octokit,
  repository: RepositoryRef,
  name: string,
  ref: string,
): Promise<Tag> {
  // ref(対象ブランチ)の最新コミットの sha を先に引く。ここで 404 になるリポジトリは
  // 対象ブランチが無いということなので、git.createRef() を呼ばずに終える
  // (「対象ブランチが無いリポジトリではタグ作成を実行しない」)。
  const branch = await client.rest.repos
    .getBranch({
      owner: repository.namespace,
      repo: repository.name,
      branch: ref,
    })
    .catch((error) => {
      if (githubStatusOf(error) === 404) throw missingBranchError(ref)
      throw toGithubConnectionError(error)
    })

  // 軽量タグは ref の作成だけで作れる(`docs/glossary.md`「軽量タグ」)。タグオブジェクトを
  // 作る git.createTag() は注釈付きタグ専用の下ごしらえなので使わず、message も渡さない。
  const [createdRef, url] = await Promise.all([
    client.rest.git
      .createRef({
        owner: repository.namespace,
        repo: repository.name,
        ref: `refs/tags/${name}`,
        sha: branch.data.commit.sha,
      })
      .catch((error) => {
        throw toGithubCreateError(error, "タグ", name)
      }),
    repositoryUrl(client, repository).catch((error) => {
      throw toGithubConnectionError(error)
    }),
  ])

  return {
    name,
    commitSha: createdRef.data.object.sha,
    webUrl: treeUrl(url, name),
  }
}

/**
 * 軽量タグを作る。`ref` はブランチ名で、その最新コミットに付く。対象ブランチが無い
 * リポジトリでは作成を実行しない(失敗として返る)。
 */
export async function createGithubTag(
  connection: Connection,
  repository: RepositoryRef,
  name: string,
  ref: string,
): Promise<Tag> {
  const client = githubClient(connection)

  return performCreateGithubTag(client, repository, name, ref)
}
