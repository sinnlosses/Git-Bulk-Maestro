import type {
  BulkOutcome,
  RepositoryRef,
  WriteArtifact,
  WriteItemInput,
} from "@git-bulk-maestro/core"

/**
 * 実行の対象1件と、その入力。入力は種別を型のまま持つ(操作ごとに別の入れ物を作ると、
 * 実行の状態も操作ごとに分かれてしまう)。
 */
export interface WriteRunItem {
  repository: RepositoryRef
  input: WriteItemInput
}

/** 1リポジトリ分の結果。成否と、失敗の理由または作られたものを持つ。 */
export type WriteRunOutcome = BulkOutcome<WriteArtifact>

/**
 * 書き込み操作を1回走らせた単位(`docs/glossary.md`「実行」)。
 *
 * アクセストークンを含む接続はここに持たせない。この値はそのまま実行の記録として
 * 残せる形にしておき、トークンが記録に混ざらないようにするため。
 */
export interface WriteRun {
  id: string
  /** 画面の隅に出す操作の名前(例: 「タグ作成」)。 */
  operationLabel: string
  startedAt: Date
  /** 実行の対象と、その1件ごとの入力。失敗分のみの再実行はここから絞って作り直す。 */
  items: readonly WriteRunItem[]
  /**
   * 走っている間は完了順(`runBulk()` の `onOutcome` の順)、終わった時点で入力順に
   * 差し替わる。進捗は届いた順に見せたいが、結果の一覧は毎回同じ並びで見せたいため。
   */
  outcomes: readonly WriteRunOutcome[]
}

/**
 * 書き込み操作の実行状態。
 *
 * 走っている実行を配列ではなく1つだけ持つ。**書き込み操作はアプリ全体で同時に1つ**
 * (`docs/requirements.md`「実行の共通仕様」)なので、2つ走っている状態を型として
 * 作れないようにしてある。読み取り操作はこの状態を通らない(いつでも並行してよい)。
 */
export type ExecutionState =
  | { status: "idle" }
  | { status: "running"; run: WriteRun }
  | { status: "finished"; run: WriteRun }

export interface StartWriteRunRequest {
  operationLabel: string
  items: readonly WriteRunItem[]
  /**
   * 確認を経て実行が始まったときに呼ぶ。確認が要る操作は `startWriteRun()` の時点では始まらず
   * (`confirmation-required`)、利用者が確認した後で始まるため、始まったことを知る手段になる。
   */
  onStarted?: () => void
}

/**
 * 実行の開始要求に対する返事。
 *
 * 開始できなかったことを呼び出し側が取りこぼさないよう、`void` ではなく理由を持つ値を返す。
 */
export type StartWriteRunResult =
  | { status: "started" }
  | { status: "blocked"; runningOperationLabel: string }
  | { status: "no-targets" }
  | { status: "connection-required" }
  /** 確認が要る操作で、確認の待ちに入った。理由ではないので文面を持たない。 */
  | { status: "confirmation-required" }

/**
 * 開始できなかった理由の文面。
 *
 * 「同時に1つ」は Web の画面だけが持つ制約(CLI は1プロセスで1回しか走らない)なので、
 * この文面は `core` ではなくここに置く。`switch` に `default` を置かないのは、理由を
 * 足したときに型エラーで気づけるようにするため。
 */
export function describeWriteRunRejection(
  rejection: Exclude<
    StartWriteRunResult,
    { status: "started" } | { status: "confirmation-required" }
  >,
): string {
  switch (rejection.status) {
    case "blocked":
      return `${rejection.runningOperationLabel}が実行中です。書き込み操作はアプリ全体で同時に1つだけ走らせるため、終わるまで実行できません。`
    case "no-targets":
      return "対象のリポジトリがありません。"
    case "connection-required":
      return "接続設定がありません。"
  }
}

/** 進捗と結果の要約。`onOutcome` が届くたびに数え直す。 */
export interface WriteRunSummary {
  total: number
  completed: number
  succeeded: number
  failed: number
}

export function summarizeRun(run: WriteRun): WriteRunSummary {
  const succeeded = run.outcomes.filter(
    (outcome) => outcome.status === "fulfilled",
  ).length
  return {
    total: run.items.length,
    completed: run.outcomes.length,
    succeeded,
    failed: run.outcomes.length - succeeded,
  }
}
