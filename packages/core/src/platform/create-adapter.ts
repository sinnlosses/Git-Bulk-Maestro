import { createGithubBranch, findGithubBranch } from "../github/branches"
import {
  createGithubChangeRequest,
  findOpenGithubChangeRequest,
  hasGithubCommitsAhead,
} from "../github/changeRequests"
import {
  findGithubWorkflow,
  findLatestGithubCiRun,
  startGithubCiRun,
} from "../github/ciRuns"
import { compareGithubRefs } from "../github/compare"
import { verifyGithubConnection } from "../github/connection"
import { listGithubNamespaces } from "../github/namespaces"
import { listAllGithubTags, listGithubBranches } from "../github/refs"
import { listGithubRepositories } from "../github/repositories"
import { setGithubDefaultBranch } from "../github/repositorySettings"
import {
  createGithubTag,
  hasGithubCommitsSince,
  listGithubTags,
} from "../github/tags"
import { createGitlabBranch, findGitlabBranch } from "../gitlab/branches"
import {
  createGitlabChangeRequest,
  findOpenGitlabChangeRequest,
  hasGitlabCommitsAhead,
} from "../gitlab/changeRequests"
import {
  findGitlabWorkflow,
  findLatestGitlabCiRun,
  startGitlabCiRun,
} from "../gitlab/ciRuns"
import { compareGitlabRefs } from "../gitlab/compare"
import { verifyGitlabConnection } from "../gitlab/connection"
import { listGitlabNamespaces } from "../gitlab/namespaces"
import { listAllGitlabTags, listGitlabBranches } from "../gitlab/refs"
import { listGitlabRepositories } from "../gitlab/repositories"
import { setGitlabDefaultBranch } from "../gitlab/repositorySettings"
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
  | "listBranches"
  | "listAllTags"
  | "createBranch"
  | "createChangeRequest"
  | "findOpenChangeRequest"
  | "hasCommitsAhead"
  | "compareRefs"
  | "setDefaultBranch"
  | "startCiRun"
  | "findLatestCiRun"
  | "findWorkflow"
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
        listBranches: (repository) =>
          listGithubBranches(connection, repository),
        listAllTags: (repository) => listAllGithubTags(connection, repository),
        createBranch: (repository, name, source) =>
          createGithubBranch(connection, repository, name, source),
        createChangeRequest: (repository, request) =>
          createGithubChangeRequest(connection, repository, request),
        findOpenChangeRequest: (repository, source, target) =>
          findOpenGithubChangeRequest(connection, repository, source, target),
        hasCommitsAhead: (repository, source, target) =>
          hasGithubCommitsAhead(connection, repository, source, target),
        compareRefs: (repository, base, head) =>
          compareGithubRefs(connection, repository, base, head),
        setDefaultBranch: (repository, name) =>
          setGithubDefaultBranch(connection, repository, name),
        startCiRun: (repository, request) =>
          startGithubCiRun(connection, repository, request),
        findLatestCiRun: (repository, ref) =>
          findLatestGithubCiRun(connection, repository, ref),
        findWorkflow: (repository, workflow) =>
          findGithubWorkflow(connection, repository, workflow),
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
        listBranches: (repository) =>
          listGitlabBranches(connection, repository),
        listAllTags: (repository) => listAllGitlabTags(connection, repository),
        createBranch: (repository, name, source) =>
          createGitlabBranch(connection, repository, name, source),
        createChangeRequest: (repository, request) =>
          createGitlabChangeRequest(connection, repository, request),
        findOpenChangeRequest: (repository, source, target) =>
          findOpenGitlabChangeRequest(connection, repository, source, target),
        hasCommitsAhead: (repository, source, target) =>
          hasGitlabCommitsAhead(connection, repository, source, target),
        compareRefs: (repository, base, head) =>
          compareGitlabRefs(connection, repository, base, head),
        setDefaultBranch: (repository, name) =>
          setGitlabDefaultBranch(connection, repository, name),
        startCiRun: (repository, request) =>
          startGitlabCiRun(connection, repository, request),
        findLatestCiRun: (repository, ref) =>
          findLatestGitlabCiRun(connection, repository, ref),
        findWorkflow: findGitlabWorkflow,
      }
  }
}
