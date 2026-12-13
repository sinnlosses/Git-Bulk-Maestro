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
  CiPrecheckInput,
  CiPrecheckResult,
  CiPreviewOptions,
  CiPreviewRow,
  CiStatusRow,
} from "./domain/ci"
export {
  computeCiPreviewRow,
  computeCiStatusRow,
  describeCiPrecheck,
  describeCiRunStatus,
  evaluateCiPrecheck,
  isCiTarget,
} from "./domain/ci"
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
  DiffRow,
  RefResolution,
  RefSpec,
  RefSpecParseResult,
  ResolveRefContext,
} from "./domain/diff"
export {
  computeDiffRow,
  DIFF_STATUS_LABEL,
  describeDiffStatus,
  describeRefSpec,
  isDiffChanged,
  parseRefSpec,
  resolveRef,
} from "./domain/diff"
export type { DiffMarkdownOptions } from "./domain/diffReport"
export {
  buildDiffCsv,
  buildDiffMarkdown,
  shortSha,
} from "./domain/diffReport"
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
  previousReleaseTag,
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
  RefMatch,
  RefMatcherResult,
  RefSearchMode,
  RefSearchRow,
  RefSearchType,
  RefSearchTypeParseResult,
} from "./domain/refSearch"
export {
  computeRefSearchRow,
  createRefMatcher,
  describeRefSearchStatus,
  isRefSearchMatched,
  parseRefSearchType,
} from "./domain/refSearch"
export type {
  ColumnResult,
  RepositoryExtras,
} from "./domain/repositoryExtras"
export {
  loadAllRepositoryExtras,
  loadRepositoryExtras,
} from "./domain/repositoryExtras"
export type {
  Branch,
  ChangeRequest,
  CiInput,
  CiRun,
  CiRunStart,
  CiRunStatus,
  CommitSummary,
  Comparison,
  DefaultBranchChange,
  Namespace,
  RefList,
  RepositoryRef,
  RepositorySummary,
  Tag,
} from "./domain/types"
export { REF_LIST_LIMIT, repositoryPath } from "./domain/types"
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
  performRunCi,
  performWriteItem,
  WRITE_OPERATION_CONFIRMATIONS,
  WRITE_OPERATION_DONE_LABELS,
  WRITE_OPERATION_LABELS,
  writeOperationLabel,
} from "./domain/writeOperation"
export type {
  Connection,
  ConnectionIdentity,
  CreateChangeRequestInput,
  PlatformAdapter,
  PlatformEndpoint,
  PlatformKind,
  StartCiRunInput,
} from "./platform/adapter"
export { isPlatformKind, PLATFORM_KINDS } from "./platform/adapter"
export { createPlatformAdapter } from "./platform/create-adapter"
export type { ConnectionFailureKind } from "./platform/errors"
export { ConnectionError, connectionFailureGuidance } from "./platform/errors"
export type { CiWorkflowRequirement } from "./platform/labels"
export {
  changeRequestLabel,
  ciRunLabel,
  ciWorkflowRequirement,
  hostExample,
  namespaceKindLabel,
  namespaceLabel,
  platformLabel,
  requiredScopes,
} from "./platform/labels"
export type { BulkOutcome, BulkReport, RunBulkOptions } from "./utils/bulk"
export { DEFAULT_CONCURRENCY, runBulk } from "./utils/bulk"
export {
  createConcurrencyLimit,
  forEachConcurrently,
} from "./utils/concurrency"
