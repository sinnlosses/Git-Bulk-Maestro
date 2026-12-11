import { ClockIcon, RotateCwIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export interface PreviewCounts {
  target: number
  excluded: number
  failed: number
  outside?: number
}

export interface PreviewPanelProps {
  /** プレビューが出ているときだけ渡す。件数と固定時刻をツールバーに出す。 */
  summary?: { counts: PreviewCounts; fixedAt: Date }
  /** プレビューを作り直す。プレビューが出ているときだけ渡す。 */
  onRebuild?: () => void
  /** プレビューの作成後に選択が変わったときの帯の文。渡すと表の上に出す。 */
  staleNotice?: string | undefined
  /** 表の下端に貼り付ける実行バー(`ExecuteBar`)。 */
  footer?: ReactNode
  children: ReactNode
}

function formatFixedAt(date: Date): string {
  return date.toLocaleTimeString("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
  })
}

/**
 * 一括操作のプレビュー(作られるものの一覧)を囲む枠。
 *
 * 一覧が主役なので枠は1つだけにし、件数と固定時刻はツールバーに、実行は表の下端に
 * 貼り付けたバーに置く。表が長くなってもスクロールのあいだ実行バーが見え続ける。
 */
export function PreviewPanel({
  summary,
  onRebuild,
  staleNotice,
  footer,
  children,
}: PreviewPanelProps) {
  return (
    <section
      className="rounded-xl border bg-card text-card-foreground shadow-xs"
      aria-labelledby="preview-panel-title"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
        <h2 id="preview-panel-title" className="text-sm font-semibold">
          プレビュー
        </h2>
        {summary !== undefined && (
          <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <div className="flex items-center gap-1.5">
              <span
                className="size-2 rounded-full bg-success"
                aria-hidden="true"
              />
              <dt className="text-muted-foreground">対象</dt>
              <dd className="font-semibold tabular-nums">
                {summary.counts.target}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="size-2 rounded-full bg-muted-foreground/60"
                aria-hidden="true"
              />
              <dt className="text-muted-foreground">対象外</dt>
              <dd className="font-semibold tabular-nums">
                {summary.counts.excluded}
              </dd>
            </div>
            {summary.counts.outside !== undefined &&
              summary.counts.outside > 0 && (
                <div className="flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-full border border-muted-foreground"
                    aria-hidden="true"
                  />
                  <dt className="text-muted-foreground">選択外</dt>
                  <dd className="font-semibold tabular-nums">
                    {summary.counts.outside}
                  </dd>
                </div>
              )}
            {summary.counts.failed > 0 && (
              <div className="flex items-center gap-1.5">
                <span
                  className="size-2 rounded-full bg-destructive"
                  aria-hidden="true"
                />
                <dt className="text-muted-foreground">取得失敗</dt>
                <dd className="font-semibold text-destructive tabular-nums">
                  {summary.counts.failed}
                </dd>
              </div>
            )}
          </dl>
        )}
        <div className="ml-auto flex items-center gap-2">
          {summary !== undefined && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                  <ClockIcon className="size-3.5" aria-hidden="true" />
                  {formatFixedAt(summary.fixedAt)} 時点で固定
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                プレビューはこの時点の状態で固定されています。日付と日時のプレースホルダも解決済みで、作り直すまで変わらず、表示どおりに実行されます
              </TooltipContent>
            </Tooltip>
          )}
          {onRebuild !== undefined && staleNotice === undefined && (
            <Button variant="ghost" size="sm" onClick={onRebuild}>
              <RotateCwIcon aria-hidden="true" />
              作り直す
            </Button>
          )}
        </div>
      </div>
      {staleNotice !== undefined && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-warning/10 px-4 py-2.5 text-sm text-warning">
          <p role="status">{staleNotice}</p>
          {onRebuild !== undefined && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto text-foreground"
              onClick={onRebuild}
            >
              <RotateCwIcon aria-hidden="true" />
              作り直す
            </Button>
          )}
        </div>
      )}
      {children}
      {footer}
    </section>
  )
}
