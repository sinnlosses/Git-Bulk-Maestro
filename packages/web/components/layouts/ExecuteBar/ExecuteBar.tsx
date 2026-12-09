import { Loader2Icon, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"

export interface ExecuteBarProps {
  /** 何に何件作るかの1文。押す直前にもう一度、件数と対象を見せる。 */
  description: ReactNode
  /** 押せない・始められなかった理由。 */
  notice: string | undefined
  label: string
  icon: LucideIcon
  disabled: boolean
  onExecute: () => void
  /**
   * この一覧から始めた実行が走っている間の進み具合。渡すと説明の代わりに進み具合を出す。
   * 画面の隅の進行状況は、これが出ている間は広い画面で引っ込む(一覧の状態列を隠さないため)。
   */
  progress?: { completed: number; total: number; failed: number } | undefined
}

function RunProgress({
  progress,
}: {
  progress: NonNullable<ExecuteBarProps["progress"]>
}) {
  const percent =
    progress.total === 0
      ? 0
      : Math.round((progress.completed / progress.total) * 100)

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2" role="status">
      <p className="flex items-center gap-2 text-sm">
        <Loader2Icon
          className="size-4 flex-none animate-spin text-primary motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span className="font-medium">実行中</span>
        <span className="text-muted-foreground tabular-nums">
          <span className="font-semibold text-foreground">
            {progress.completed}
          </span>{" "}
          / {progress.total} 件
        </span>
        {progress.failed > 0 && (
          <span className="text-destructive tabular-nums">
            失敗 {progress.failed} 件
          </span>
        )}
      </p>
      <Progress value={percent} aria-label="進捗" className="h-1.5" />
    </div>
  )
}

/**
 * プレビューの下端の実行バー。広い画面では表をスクロールしても画面の下に残る。
 * 狭い画面では2段になって表を隠しすぎるので、貼り付けずに表の後ろに置く。
 */
export function ExecuteBar({
  description,
  notice,
  label,
  icon: Icon,
  disabled,
  onExecute,
  progress,
}: ExecuteBarProps) {
  return (
    <div
      data-execute-bar=""
      data-run-progress={progress === undefined ? undefined : ""}
      className="z-10 flex flex-col gap-3 rounded-b-xl border-t bg-card px-4 py-3 sm:sticky sm:bottom-0 sm:flex-row sm:items-center sm:gap-4"
    >
      {progress === undefined ? (
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-sm">{description}</p>
          {notice !== undefined && (
            <p className="text-xs text-warning" role="status">
              {notice}
            </p>
          )}
        </div>
      ) : (
        <RunProgress progress={progress} />
      )}
      <Button
        className="w-full sm:w-auto"
        onClick={onExecute}
        disabled={disabled}
      >
        <Icon aria-hidden="true" />
        {label}
      </Button>
    </div>
  )
}
