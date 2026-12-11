import { Gitlab } from "@gitbeaker/rest"
import type { RepositoryRef } from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGitlabCreateError } from "./errors"

/**
 * デフォルトブランチを `name` に変える。変更後のデフォルトブランチを返す。
 *
 * 失敗の理由はリポジトリごとの結果としてそのまま一覧に出るため、よくある失敗
 * (権限が無い・変更を拒否された)は日本語の理由に置き換えて投げる。
 */
export async function setGitlabDefaultBranch(
  connection: Connection,
  repository: RepositoryRef,
  name: string,
): Promise<string> {
  const gitlab = new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })
  const updated = await gitlab.Projects.edit(repositoryPath(repository), {
    defaultBranch: name,
  }).catch((error) => {
    throw toGitlabCreateError(error, "デフォルトブランチ", name, "変更")
  })
  return updated.default_branch ?? name
}
