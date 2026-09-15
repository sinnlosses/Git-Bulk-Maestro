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
export type { TagPrecheckInput, TagPrecheckResult } from "./domain/precheck"
export {
  describeTagPrecheck,
  evaluateTagPrecheck,
  isTagCreationTarget,
} from "./domain/precheck"
export type {
  CreateTagRequest,
  Namespace,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "./domain/types"
export { repositoryPath } from "./domain/types"
export { verifyGithubConnection } from "./github/connection"
export { listGithubNamespaces } from "./github/namespaces"
export { listGithubRepositories } from "./github/repositories"
export {
  createGithubTag,
  createGithubTags,
  hasGithubCommitsSince,
  listGithubTags,
} from "./github/tags"
export { verifyGitlabConnection } from "./gitlab/connection"
export { listGitlabNamespaces } from "./gitlab/namespaces"
export { listGitlabRepositories } from "./gitlab/repositories"
export {
  createGitlabTag,
  createGitlabTags,
  hasGitlabCommitsSince,
  listGitlabTags,
} from "./gitlab/tags"
export type {
  Connection,
  ConnectionIdentity,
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
