import type { PlatformAdapter } from "../platform/adapter"
import type { Branch, ChangeRequest, RepositoryRef, Tag } from "./types"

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

/** すべての書き込み操作の1件を実行できるアダプタ。 */
export type WriteAdapter = Pick<
  PlatformAdapter,
  "createTag" | "createBranch" | "createChangeRequest"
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
  }
}
