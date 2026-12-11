import type { RepositoryRef } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { githubClient } from "./client"
import { toGithubCreateError } from "./errors"

/**
 * デフォルトブランチを `name` に変える。変更後のデフォルトブランチを返す。
 *
 * 失敗の理由はリポジトリごとの結果としてそのまま一覧に出るため、よくある失敗
 * (権限が無い・変更を拒否された)は日本語の理由に置き換えて投げる。
 */
export async function setGithubDefaultBranch(
  connection: Connection,
  repository: RepositoryRef,
  name: string,
): Promise<string> {
  const client = githubClient(connection)
  const updated = await client.rest.repos
    .update({
      owner: repository.namespace,
      repo: repository.name,
      default_branch: name,
    })
    .catch((error) => {
      throw toGithubCreateError(error, "デフォルトブランチ", name, "変更")
    })
  return updated.data.default_branch
}
