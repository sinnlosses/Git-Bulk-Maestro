import {
  createPlatformAdapter,
  type PlatformKind,
  type RepositoryRef,
} from "@git-bulk-maestro/core"
import { FAKE_PLATFORM_TOKEN } from "@git-bulk-maestro/fake-platform"
import { FAKE_PLATFORM_ORIGIN } from "./origins"

type Target = {
  platformRadio: RegExp
  host: string
  scopes: string
  /** 接続設定の「必要なスコープの目安」に出る語。 */
  scopeGuideTerms: readonly string[]
  /** 目安に出てはいけない語。 */
  scopeGuideAbsent: readonly string[]
  namespaceLabel: string
  changeRequestColumn: string
  changeRequestOperation: string
  /** 作成した変更リクエストのページの URL の末尾(番号を除く)。 */
  changeRequestPath: string
  /** CiRun の表示語。一覧の列の見出し「直近の〜」に使う。 */
  ciRunTerm: string
  /** ワークフローの入力が要るプラットフォームで入れるファイル名。要らなければ `undefined`。 */
  ciWorkflow: string | undefined
  /** 直近の CiRun のページの URL に含まれる文字列。 */
  ciRunLinkPath: string
  /** CI の開始の結果のリンクの URL に含まれる文字列。 */
  ciStartLinkPath: string
  /** 既定のブランチで CI 実行のプレビューを作ったときの、対象の件数。 */
  ciTargets: number
  /** ブランチ `release/2026-08` で CI 実行のプレビューを作ったときの、対象の件数。 */
  ciReleaseTargets: number
  /** 差分レポートの比較のページの URL に含まれる文字列。 */
  compareLinkPath: string
  /** ref のページの URL に含まれる文字列(この後に ref の名前が続く)。 */
  refLinkPath: string
}

export const TARGETS: Record<PlatformKind, Target> = {
  github: {
    platformRadio: /^GitHub/,
    host: `${FAKE_PLATFORM_ORIGIN}/github`,
    scopes: "repo, read:org",
    scopeGuideTerms: [
      "repo",
      "read:org",
      "Contents",
      "Pull requests",
      "Actions",
      "Administration",
      "Metadata",
    ],
    scopeGuideAbsent: [],
    namespaceLabel: "Organization",
    changeRequestColumn: "未対応のプルリクエスト",
    changeRequestOperation: "プルリクエスト作成",
    changeRequestPath: "/pull/",
    ciRunTerm: "ワークフロー実行",
    ciWorkflow: "ci.yml",
    ciRunLinkPath: "/actions/runs/",
    ciStartLinkPath: "/actions/workflows/ci.yml",
    ciTargets: 6,
    ciReleaseTargets: 1,
    compareLinkPath: "/compare/",
    refLinkPath: "/tree/",
  },
  gitlab: {
    platformRadio: /^GitLab/,
    host: `${FAKE_PLATFORM_ORIGIN}/gitlab`,
    scopes: "api",
    scopeGuideTerms: ["api", "read_api"],
    scopeGuideAbsent: ["write_repository", "read_repository"],
    namespaceLabel: "グループ",
    changeRequestColumn: "未対応のMR",
    changeRequestOperation: "MR作成",
    changeRequestPath: "/-/merge_requests/",
    ciRunTerm: "パイプライン",
    ciWorkflow: undefined,
    ciRunLinkPath: "/-/pipelines/",
    ciStartLinkPath: "/-/pipelines/",
    ciTargets: 12,
    ciReleaseTargets: 3,
    compareLinkPath: "/-/compare/",
    refLinkPath: "/-/tree/",
  },
}

export function adapterFor(target: PlatformKind) {
  return createPlatformAdapter({
    endpoint: { kind: target, baseUrl: TARGETS[target].host },
    token: FAKE_PLATFORM_TOKEN,
  })
}

export function ref(name: string): RepositoryRef {
  return { namespace: "acme-platform", name }
}
