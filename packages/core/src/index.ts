export type {
  BranchPrecheckInput,
  BranchPrecheckResult,
  BranchPreviewRow,
} from "./domain/branch"
export {
  BRANCH_PLACEHOLDER_NAMES,
  computeBranchPreviewRow,
  describeBranchPrecheck,
  evaluateBranchPrecheck,
  isBranchCreationTarget,
  resolveBranchPattern,
} from "./domain/branch"
export type {
  ChangeRequestPrecheckInput,
  ChangeRequestPrecheckResult,
  ChangeRequestPreviewInput,
  ChangeRequestPreviewRow,
  ChangeRequestTitleContext,
} from "./domain/changeRequest"
export {
  CHANGE_REQUEST_PLACEHOLDER_NAMES,
  computeChangeRequestPreviewRow,
  describeChangeRequestPrecheck,
  evaluateChangeRequestPrecheck,
  isChangeRequestTarget,
  resolveChangeRequestTarget,
  resolveChangeRequestTitle,
} from "./domain/changeRequest"
export type {
  DefaultBranchPrecheckInput,
  DefaultBranchPrecheckResult,
  DefaultBranchPreviewRow,
} from "./domain/defaultBranch"
export {
  computeDefaultBranchPreviewRow,
  describeDefaultBranchPrecheck,
  evaluateDefaultBranchPrecheck,
  isDefaultBranchTarget,
} from "./domain/defaultBranch"
export type {
  DateFormat,
  DateTimeFormat,
  PatternFormats,
  PatternParseResult,
  PatternResolution,
  PatternToken,
} from "./domain/pattern"
export {
  KNOWN_PLACEHOLDER_NAMES,
  latestReleaseTag,
  parsePattern,
  resolvePattern,
} from "./domain/pattern"
export type {
  TagPrecheckInput,
  TagPrecheckResult,
  TagPreviewRow,
} from "./domain/precheck"
export {
  computeTagPreviewRow,
  describeTagPrecheck,
  evaluateTagPrecheck,
  isTagCreationTarget,
} from "./domain/precheck"
export type {
  Branch,
  ChangeRequest,
  CreateTagRequest,
  DefaultBranchChange,
  Namespace,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "./domain/types"
export { repositoryPath } from "./domain/types"
export type {
  WriteAdapter,
  WriteArtifact,
  WriteArtifactSummary,
  WriteItemInput,
  WriteOperationKind,
} from "./domain/writeOperation"
export {
  describeWriteArtifact,
  describeWriteChange,
  performChangeDefaultBranch,
  performCreateBranch,
  performCreateChangeRequest,
  performCreateTag,
  performWriteItem,
  WRITE_OPERATION_CONFIRMATIONS,
  WRITE_OPERATION_DONE_LABELS,
  WRITE_OPERATION_LABELS,
  writeOperationLabel,
} from "./domain/writeOperation"
export { createGithubBranch, findGithubBranch } from "./github/branches"
export {
  createGithubChangeRequest,
  findOpenGithubChangeRequest,
  hasGithubCommitsAhead,
} from "./github/changeRequests"
export { verifyGithubConnection } from "./github/connection"
export { listGithubNamespaces } from "./github/namespaces"
export { listGithubRepositories } from "./github/repositories"
export { setGithubDefaultBranch } from "./github/repositorySettings"
export {
  createGithubTag,
  createGithubTags,
  hasGithubCommitsSince,
  listGithubTags,
} from "./github/tags"
export { createGitlabBranch, findGitlabBranch } from "./gitlab/branches"
export {
  createGitlabChangeRequest,
  findOpenGitlabChangeRequest,
  hasGitlabCommitsAhead,
} from "./gitlab/changeRequests"
export { verifyGitlabConnection } from "./gitlab/connection"
export { listGitlabNamespaces } from "./gitlab/namespaces"
export { listGitlabRepositories } from "./gitlab/repositories"
export { setGitlabDefaultBranch } from "./gitlab/repositorySettings"
export {
  createGitlabTag,
  createGitlabTags,
  hasGitlabCommitsSince,
  listGitlabTags,
} from "./gitlab/tags"
export type {
  Connection,
  ConnectionIdentity,
  CreateChangeRequestInput,
  PlatformAdapter,
  PlatformEndpoint,
  PlatformKind,
} from "./platform/adapter"
export { isPlatformKind } from "./platform/adapter"
export { createPlatformAdapter } from "./platform/create-adapter"
export type { ConnectionFailureKind } from "./platform/errors"
export { ConnectionError } from "./platform/errors"
export {
  changeRequestLabel,
  ciRunLabel,
  hostExample,
  namespaceLabel,
  platformLabel,
  requiredScopes,
} from "./platform/labels"
export type { BulkOutcome, BulkReport, RunBulkOptions } from "./utils/bulk"
export { runBulk } from "./utils/bulk"
