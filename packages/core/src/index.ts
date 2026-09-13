export type {
  DateFormat,
  DateTimeFormat,
  PatternFormats,
  PatternResolution,
} from "./domain/pattern"
export { resolvePattern } from "./domain/pattern"
export type {
  Namespace,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "./domain/types"
export { repositoryPath } from "./domain/types"
export { verifyGithubConnection } from "./github/connection"
export { listGithubNamespaces } from "./github/namespaces"
export { listGithubRepositories } from "./github/repositories"
export { verifyGitlabConnection } from "./gitlab/connection"
export { listGitlabNamespaces } from "./gitlab/namespaces"
export { listGitlabRepositories } from "./gitlab/repositories"
export type {
  Connection,
  ConnectionIdentity,
  PlatformAdapter,
  PlatformEndpoint,
  PlatformKind,
} from "./platform/adapter"
export { createPlatformAdapter } from "./platform/create-adapter"
export type { ConnectionFailureKind } from "./platform/errors"
export { ConnectionError } from "./platform/errors"
export {
  changeRequestLabel,
  ciRunLabel,
  namespaceLabel,
  platformLabel,
} from "./platform/labels"
export type { BulkOutcome, BulkReport, RunBulkOptions } from "./utils/bulk"
export { runBulk } from "./utils/bulk"
