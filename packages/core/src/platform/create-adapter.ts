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
  listGithubTagsContaining,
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
  listGitlabTagsContaining,
} from "../gitlab/tags"
import type { Connection, PlatformAdapter } from "./adapter"

/**
 * 接続からプラットフォームごとの実装を選び、関数テーブルとして組み立てる。呼び出し側は
 * これだけを使い、`connection.endpoint.kind` を自分で見ない。
 */
export function createPlatformAdapter(connection: Connection): PlatformAdapter {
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
        listTagsContaining: (repository, text) =>
          listGithubTagsContaining(connection, repository, text),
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
        listTagsContaining: (repository, text) =>
          listGitlabTagsContaining(connection, repository, text),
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
