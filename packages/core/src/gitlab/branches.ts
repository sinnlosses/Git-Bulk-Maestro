import { GitbeakerRequestError, Gitlab } from "@gitbeaker/rest"
import type { Branch, RepositoryRef } from "../domain/types"
import { repositoryPath } from "../domain/types"
import type { Connection } from "../platform/adapter"
import { toGitlabConnectionError } from "./errors"

function statusOf(error: unknown): number | undefined {
  return error instanceof GitbeakerRequestError
    ? error.cause?.response.status
    : undefined
}

// BranchSchema は Record<string, unknown> を継承しているため、web_url の型が string に
// 絞られない。実行時に確かめてから使う。
function webUrlOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

function client(connection: Connection): InstanceType<typeof Gitlab> {
  return new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
  })
}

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
    const branch = await client(connection).Branches.show(
      repositoryPath(repository),
      name,
    )
    return {
      name: branch.name,
      commitSha: branch.commit.id,
      webUrl: webUrlOf(branch.web_url),
    }
  } catch (error) {
    if (statusOf(error) === 404) return undefined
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
  const gitlab = client(connection)
  const projectId = repositoryPath(repository)

  // Branches.create() は ref にコミット SHA やタグも受け付けるため、元が「ブランチ」で
  // あることを先に確かめる(タグ名を誤って渡しても作られてしまうのを防ぐ)。
  await gitlab.Branches.show(projectId, source).catch((error) => {
    if (statusOf(error) === 404) {
      throw new Error(`元ブランチがありません: ${source}`)
    }
    throw toGitlabConnectionError(error)
  })

  const created = await gitlab.Branches.create(projectId, name, source).catch(
    (error) => {
      const status = statusOf(error)
      const message = error instanceof Error ? error.message : ""
      if (status === 400) {
        if (message.includes("already exists")) {
          throw new Error(`同名のブランチが既にあります: ${name}`)
        }
        throw new Error(`ブランチを作成できません(${message})`)
      }
      if (status === 403) {
        throw new Error(
          "ブランチを作成する権限がありません(トークンの権限を確認してください)",
        )
      }
      throw toGitlabConnectionError(error)
    },
  )

  return {
    name: created.name,
    commitSha: created.commit.id,
    webUrl: webUrlOf(created.web_url),
  }
}
