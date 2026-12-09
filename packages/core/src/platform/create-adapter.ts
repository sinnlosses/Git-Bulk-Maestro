import { createGithubBranch, findGithubBranch } from "../github/branches"
import { verifyGithubConnection } from "../github/connection"
import { listGithubNamespaces } from "../github/namespaces"
import { listGithubRepositories } from "../github/repositories"
import {
  createGithubTag,
  hasGithubCommitsSince,
  listGithubTags,
} from "../github/tags"
import { createGitlabBranch, findGitlabBranch } from "../gitlab/branches"
import { verifyGitlabConnection } from "../gitlab/connection"
import { listGitlabNamespaces } from "../gitlab/namespaces"
import { listGitlabRepositories } from "../gitlab/repositories"
import {
  createGitlabTag,
  hasGitlabCommitsSince,
  listGitlabTags,
} from "../gitlab/tags"
import type { Connection, PlatformAdapter } from "./adapter"

/**
 * 接続からプラットフォームごとの実装を選び、関数テーブルとして組み立てる。呼び出し側は
 * これだけを使い、`connection.endpoint.kind` を自分で見ない。
 *
 * 戻り値は今実装があるメソッドだけに絞ってある。後続タスクで実装が増えたら、この `Pick` に
 * 並びを足していく(未実装のメソッドにスタブは置かない)。
 */
export function createPlatformAdapter(
  connection: Connection,
): Pick<
  PlatformAdapter,
  | "verifyConnection"
  | "listNamespaces"
  | "listRepositories"
  | "listTags"
  | "hasCommitsSince"
  | "createTag"
  | "findBranch"
  | "createBranch"
> {
  // `default` を置かないのは、プラットフォームを増やしたときに型エラーで気づけるように
  // するため(`platform/labels.ts` と同じ形)。
  switch (connection.endpoint.kind) {
    case "github":
      return {
        verifyConnection: () => verifyGithubConnection(connection),
        listNamespaces: () => listGithubNamespaces(connection),
        listRepositories: (namespace) =>
          listGithubRepositories(connection, namespace),
        listTags: (repository) => listGithubTags(connection, repository),
        hasCommitsSince: (repository, tag, ref) =>
          hasGithubCommitsSince(connection, repository, tag, ref),
        createTag: (repository, name, ref) =>
          createGithubTag(connection, repository, name, ref),
        findBranch: (repository, name) =>
          findGithubBranch(connection, repository, name),
        createBranch: (repository, name, source) =>
          createGithubBranch(connection, repository, name, source),
      }
    case "gitlab":
      return {
        verifyConnection: () => verifyGitlabConnection(connection),
        listNamespaces: () => listGitlabNamespaces(connection),
        listRepositories: (namespace) =>
          listGitlabRepositories(connection, namespace),
        listTags: (repository) => listGitlabTags(connection, repository),
        hasCommitsSince: (repository, tag, ref) =>
          hasGitlabCommitsSince(connection, repository, tag, ref),
        createTag: (repository, name, ref) =>
          createGitlabTag(connection, repository, name, ref),
        findBranch: (repository, name) =>
          findGitlabBranch(connection, repository, name),
        createBranch: (repository, name, source) =>
          createGitlabBranch(connection, repository, name, source),
      }
  }
}
