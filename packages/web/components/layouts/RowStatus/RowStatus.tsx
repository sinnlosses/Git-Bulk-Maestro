import { cn } from "@/lib/utils"
import type { RowRunStatus } from "../../../features/execution"
import { ExternalLink } from "../ExternalLink"
import { StatusPill, type StatusPillTone, StatusWithNote } from "../StatusPill"

/**
 * プレビューの1行の状態。事前チェックの結果と、実行を始めたあとの結果を同じ場所で切り替える。
 *
 * - `target`: 実行の対象
 * - `warning`: 対象だが、実行すると失敗する見込みがある(対象ブランチが見つからない、など)
 * - `excluded`: 対象外。理由は既定で淡く、`severity` が `error` なら赤くする
 * - `failed`: 事前チェックの情報そのものが取れなかった
 * - `outside`: 選択していないリポジトリ
 * - `unread`: プレビューを作った後に選択に加えて、まだ事前チェックしていない
 * - `pending`: 実行の結果待ち(待機中と実行中をまとめたもの)
 * - `succeeded` / `run-failed`: 実行の結果
 */
export type RowStatusTone =
  | "target"
  | "warning"
  | "excluded"
  | "failed"
  | "pending"
  | "succeeded"
  | "run-failed"
  | "outside"
  | "unread"

export interface RowStatusProps {
  tone: RowStatusTone
  /** ピルの語。省略すると `tone` ごとの既定の語。実行の結果は操作の定義が持つ語を渡す。 */
  label?: string | undefined
  /** ラベルの横に出す補足(理由・作ったものの名前)。 */
  reason?: string | undefined
  /** 補足をリンクにする先。作ったものの URL を渡す。 */
  href?: string | undefined
  /** 対象外の理由が「作れない・衝突する」類なら `error`、「差分がない」類なら `info`。 */
  severity?: "info" | "error"
}

const LABEL: Readonly<Record<RowStatusTone, string>> = {
  target: "対象",
  warning: "注意",
  excluded: "対象外",
  failed: "取得失敗",
  pending: "処理中",
  succeeded: "完了",
  "run-failed": "失敗",
  outside: "選択外",
  unread: "未取得",
}

const PILL_TONE: Readonly<Record<RowStatusTone, StatusPillTone>> = {
  target: "success",
  warning: "warning",
  excluded: "muted",
  failed: "danger",
  pending: "active",
  succeeded: "success",
  "run-failed": "danger",
  outside: "outline",
  unread: "outline",
}

const WRAPPED_REASON: ReadonlySet<RowStatusTone> = new Set([
  "warning",
  "failed",
  "run-failed",
])

function reasonColor(
  tone: RowStatusTone,
  severity: "info" | "error",
): string | undefined {
  switch (tone) {
    case "failed":
    case "run-failed":
      return "text-destructive"
    case "warning":
      return "text-warning"
    case "excluded":
      return severity === "error" ? "text-destructive" : "text-muted-foreground"
    default:
      return "text-muted-foreground"
  }
}

export function RowStatus({
  tone,
  label,
  reason,
  href,
  severity = "info",
}: RowStatusProps) {
  return (
    <StatusWithNote
      // 行が対象→処理中→結果と移るとき、同じ要素の色だけを切り替えて動きを抑える。
      pill={<StatusPill tone={PILL_TONE[tone]} label={label ?? LABEL[tone]} />}
      note={
        reason !== undefined && (
          <span
            className={cn(
              "min-w-0 max-w-full text-sm break-words whitespace-normal",
              // 失敗と注意の理由は読み切れることを優先して折り返す。ほかは広い画面では1行に収める。
              !WRAPPED_REASON.has(tone) && "sm:truncate",
              reasonColor(tone, severity),
            )}
            title={reason}
          >
            {href === undefined ? (
              reason
            ) : (
              <ExternalLink href={href} className="font-mono text-[13px]">
                {reason}
              </ExternalLink>
            )}
          </span>
        )
      }
    />
  )
}

/**
 * 実行の状態を `RowStatus` の Props にする。行の部品を差し替えずに Props だけを変えることで、
 * 対象→処理中→結果の移り変わりを同じ要素の色の切り替えにする。
 */
export function rowStatusOfRun(status: RowRunStatus): RowStatusProps {
  switch (status.status) {
    case "pending":
      return { tone: "pending" }
    case "succeeded":
      // 作ったものの名前は隣の列に出ているので、リンクにできるときだけ繰り返す。
      return status.artifactUrl === undefined
        ? { tone: "succeeded", label: status.doneLabel }
        : {
            tone: "succeeded",
            label: status.doneLabel,
            reason: status.artifactName,
            href: status.artifactUrl,
          }
    case "failed":
      return { tone: "run-failed", reason: status.reason }
  }
}
