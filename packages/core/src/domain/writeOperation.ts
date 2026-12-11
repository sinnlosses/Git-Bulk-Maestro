import type { PlatformAdapter } from "../platform/adapter"
import type {
  Branch,
  ChangeRequest,
  CiInput,
  CiRunStart,
  DefaultBranchChange,
  RepositoryRef,
  Tag,
} from "./types"

/**
 * 書き込み操作の種別ごとの、1件の入力と作成物の型。
 *
 * 種別はこのキーから導く。キーを1つ足すと `WriteItemInput`・`WriteArtifact` の両方に
 * 種別が増え、下の `switch` が型エラーになるので、足すべき分岐を取りこぼさない。
 */
interface WriteOperationTypes {
  "create-tag": {
    input: {
      /** タグを打つ対象ブランチ。 */
      ref: string
      /** 解決済みのタグ名。実行時に作り直さない。 */
      name: string
    }
    artifact: Tag
  }
  "create-branch": {
    input: {
      /** 作成元のブランチ。 */
      source: string
      /** 解決済みのブランチ名。実行時に作り直さない。 */
      name: string
    }
    artifact: Branch
  }
  "create-change-request": {
    input: {
      source: string
      /** 解決済みのターゲットブランチ。省略時の既定ブランチも、プレビューで決めた値を使う。 */
      target: string
      /** 解決済みのタイトル。実行時に作り直さない。 */
      title: string
      /** プレースホルダを解決しない、入力そのままの説明。 */
      description: string
      draft: boolean
    }
    artifact: ChangeRequest
  }
  "change-default-branch": {
    input: {
      /** 新しいデフォルトブランチ。 */
      branch: string
      /** プレビューで固定した、変更前のデフォルトブランチ。 */
      current: string
    }
    artifact: DefaultBranchChange
  }
  "run-ci": {
    input: {
      /** CI を開始するブランチ。省略時の既定ブランチも、プレビューで決めた値を使う。 */
      ref: string
      /** ワークフローの入力が要らないプラットフォームでは `undefined`。 */
      workflow: string | undefined
      inputs: readonly CiInput[]
    }
    artifact: CiRunStart
  }
}

export type WriteOperationKind = keyof WriteOperationTypes

/**
 * 書き込み操作1リポジトリ分の入力。プレビューで固定した値をそのまま持つ。
 *
 * 失敗分のみの再実行はこの値を再利用するため、2回目も同じ名前が使われる
 * (`docs/requirements.md`「タグ作成 / 日時」)。
 */
export type WriteItemInput = {
  [K in WriteOperationKind]: { kind: K } & WriteOperationTypes[K]["input"]
}[WriteOperationKind]

/** 書き込み操作が作ったもの。 */
export type WriteArtifact = {
  [K in WriteOperationKind]: {
    kind: K
    value: WriteOperationTypes[K]["artifact"]
  }
}[WriteOperationKind]

/** 作成物を一覧と履歴に出すときの名前とリンク。リンクはプラットフォームが返した場合だけ持つ。 */
export interface WriteArtifactSummary {
  name: string
  url: string | undefined
}

/**
 * 書き込み操作の名前。画面の見出し・実行の進行状況・履歴の操作名に使う。
 *
 * 保存済みの履歴は操作をこの名前で引くため、名前を変えると前回の実行が見えなくなる。
 * すべての種別をキーに持つので、種別を足して名前を足し忘れると型エラーになる。Web のテストは
 * これを種別の一覧として読み、ナビの項目名と突き合わせる。
 */
export const WRITE_OPERATION_LABELS: Readonly<
  Record<WriteOperationKind, string>
> = {
  "create-tag": "タグ作成",
  "create-branch": "ブランチ作成",
  "create-change-request": "変更リクエスト作成",
  "change-default-branch": "デフォルトブランチ変更",
  "run-ci": "CI 実行",
}

/**
 * 実行が成功した行の状態の語。操作が行うこと(作成・変更)に合わせる。
 *
 * すべての種別をキーに持つので、種別を足して語を決め忘れると型エラーになる。
 */
export const WRITE_OPERATION_DONE_LABELS: Readonly<
  Record<WriteOperationKind, string>
> = {
  "create-tag": "作成済み",
  "create-branch": "作成済み",
  "create-change-request": "作成済み",
  "change-default-branch": "変更済み",
  "run-ci": "開始済み",
}

/**
 * 実行の前に利用者へ確認を求める操作の定義。危険操作だけが `phrase`(タイプ入力で一致させる
 * 操作名)と `caution`(影響を伝える1文)を持ち、確認の要らない操作は `undefined`。
 *
 * すべての種別をキーに持つので、種別を足して確認の要否を決め忘れると型エラーになる。
 */
export const WRITE_OPERATION_CONFIRMATIONS: Readonly<
  Record<WriteOperationKind, { phrase: string; caution: string } | undefined>
> = {
  "create-tag": undefined,
  "create-branch": undefined,
  "create-change-request": undefined,
  "run-ci": undefined,
  "change-default-branch": {
    phrase: "change-default",
    caution:
      "オープン中の変更リクエストのターゲット、CI の設定、クローン済みのローカル環境に影響します。",
  },
}

/** 確認のダイアログに出す、1件の変更の内容。確認の要らない操作は `undefined`。 */
export function describeWriteChange(input: WriteItemInput): string | undefined {
  switch (input.kind) {
    case "create-tag":
    case "create-branch":
    case "create-change-request":
    case "run-ci":
      return undefined
    case "change-default-branch":
      return `${input.current} → ${input.branch}`
  }
}

export function writeOperationLabel(kind: WriteOperationKind): string {
  return WRITE_OPERATION_LABELS[kind]
}

/** タグ作成の1件を実行する。 */
export function performCreateTag(
  adapter: Pick<PlatformAdapter, "createTag">,
  repository: RepositoryRef,
  input: WriteOperationTypes["create-tag"]["input"],
): Promise<Tag> {
  return adapter.createTag(repository, input.name, input.ref)
}

/** ブランチ作成の1件を実行する。 */
export function performCreateBranch(
  adapter: Pick<PlatformAdapter, "createBranch">,
  repository: RepositoryRef,
  input: WriteOperationTypes["create-branch"]["input"],
): Promise<Branch> {
  return adapter.createBranch(repository, input.name, input.source)
}

export function performCreateChangeRequest(
  adapter: Pick<PlatformAdapter, "createChangeRequest">,
  repository: RepositoryRef,
  input: WriteOperationTypes["create-change-request"]["input"],
): Promise<ChangeRequest> {
  return adapter.createChangeRequest(repository, {
    source: input.source,
    target: input.target,
    title: input.title,
    description: input.description,
    draft: input.draft,
  })
}

export async function performChangeDefaultBranch(
  adapter: Pick<PlatformAdapter, "setDefaultBranch">,
  repository: RepositoryRef,
  input: WriteOperationTypes["change-default-branch"]["input"],
): Promise<DefaultBranchChange> {
  const current = await adapter.setDefaultBranch(repository, input.branch)
  return { previous: input.current, current }
}

/** CI 実行の1件を実行する。 */
export function performRunCi(
  adapter: Pick<PlatformAdapter, "startCiRun">,
  repository: RepositoryRef,
  input: WriteOperationTypes["run-ci"]["input"],
): Promise<CiRunStart> {
  return adapter.startCiRun(repository, {
    ref: input.ref,
    workflow: input.workflow,
    inputs: input.inputs,
  })
}

/** すべての書き込み操作の1件を実行できるアダプタ。 */
export type WriteAdapter = Pick<
  PlatformAdapter,
  | "createTag"
  | "createBranch"
  | "createChangeRequest"
  | "setDefaultBranch"
  | "startCiRun"
>

/**
 * 入力の種別に応じて1件を実行する。種別を型のまま持つ実行の記録(Web)から呼ぶ。
 * 操作が決まっている呼び出し側(CLI のコマンド)は、`performCreateTag()` などを直に呼ぶ。
 */
export async function performWriteItem(
  adapter: WriteAdapter,
  repository: RepositoryRef,
  input: WriteItemInput,
): Promise<WriteArtifact> {
  switch (input.kind) {
    case "create-tag":
      return {
        kind: "create-tag",
        value: await performCreateTag(adapter, repository, input),
      }
    case "create-branch":
      return {
        kind: "create-branch",
        value: await performCreateBranch(adapter, repository, input),
      }
    case "create-change-request":
      return {
        kind: "create-change-request",
        value: await performCreateChangeRequest(adapter, repository, input),
      }
    case "change-default-branch":
      return {
        kind: "change-default-branch",
        value: await performChangeDefaultBranch(adapter, repository, input),
      }
    case "run-ci":
      return {
        kind: "run-ci",
        value: await performRunCi(adapter, repository, input),
      }
  }
}

/** 作成物の名前とリンク。Web の一覧・進行状況・履歴が同じ値を出すために `core` に置く。 */
export function describeWriteArtifact(
  artifact: WriteArtifact,
): WriteArtifactSummary {
  switch (artifact.kind) {
    case "create-tag":
      return { name: artifact.value.name, url: artifact.value.webUrl }
    case "create-branch":
      return { name: artifact.value.name, url: artifact.value.webUrl }
    case "create-change-request":
      return { name: `#${artifact.value.number}`, url: artifact.value.webUrl }
    case "change-default-branch":
      return {
        name: `${artifact.value.previous} → ${artifact.value.current}`,
        url: undefined,
      }
    case "run-ci":
      return { name: artifact.value.ref, url: artifact.value.webUrl }
  }
}
