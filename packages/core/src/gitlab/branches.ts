import type { Branch, RepositoryRef } from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { gitlabClient } from "./client"
import {
  gitlabStatusOf,
  toGitlabConnectionError,
  toGitlabCreateError,
} from "./errors"
import { webUrlOf } from "./links"

/**
 * 名前を指定してブランチを1件引く。存在しなければ `undefined`。それ以外の失敗は
 * `ConnectionError` を投げる。
 */
export async function findGitlabBranch(
  connection: Connection,
  repository: RepositoryRef,
  name: string,
): Promise<Branch | undefined> {
  try {
    const branch = await gitlabClient(connection).Branches.show(
      repositoryPath(repository),
      name,
    )
    return {
      name: branch.name,
      commitSha: branch.commit.id,
      webUrl: webUrlOf(branch.web_url),
    }
  } catch (error) {
    if (gitlabStatusOf(error) === 404) return undefined
    throw toGitlabConnectionError(error)
  }
}

/**
 * `source` の最新コミットから `name` のブランチを作る。
 *
 * 失敗の理由はリポジトリごとの結果としてそのまま一覧に出るため、よくある失敗
 * (元ブランチが無い・同名がある・権限が無い)は日本語の理由に置き換えて投げる。
 */
export async function createGitlabBranch(
  connection: Connection,
  repository: RepositoryRef,
  name: string,
  source: string,
): Promise<Branch> {
  const gitlab = gitlabClient(connection)
  const projectId = repositoryPath(repository)

  // Branches.create() は ref にコミット SHA やタグも受け付けるため、元が「ブランチ」で
  // あることを先に確かめる(タグ名を誤って渡しても作られてしまうのを防ぐ)。
  await gitlab.Branches.show(projectId, source).catch((error) => {
    if (gitlabStatusOf(error) === 404) {
      throw new Error(`元ブランチがありません: ${source}`)
    }
    throw toGitlabConnectionError(error)
  })

  const created = await gitlab.Branches.create(projectId, name, source).catch(
    (error) => {
      throw toGitlabCreateError(error, "ブランチ", name)
    },
  )

  return {
    name: created.name,
    commitSha: created.commit.id,
    webUrl: webUrlOf(created.web_url),
  }
}
