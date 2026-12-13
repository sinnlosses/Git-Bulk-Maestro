import { FolderTreeIcon, PlugIcon } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

export interface PreconditionNoticeProps {
  status: "connection-required" | "namespace-required"
}

/**
 * 接続設定か対象 Namespace が欠けていて、画面の本体を出せないときの案内。
 * ダッシュボードと各操作画面が同じ文言で出す。
 */
export function PreconditionNotice({ status }: PreconditionNoticeProps) {
  return (
    <Empty className="border border-dashed py-14 [&_[data-slot=empty-description]]:max-w-md">
      {status === "connection-required" ? (
        <>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PlugIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>接続設定がありません</EmptyTitle>
            <EmptyDescription>
              {
                "GitHub か GitLab への接続を1つ設定すると、ここに一覧が表示されます。トークンはこの端末のブラウザにだけ保存されます。"
              }
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/connection">接続設定を開く</Link>
            </Button>
          </EmptyContent>
        </>
      ) : (
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderTreeIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>対象の Namespace が未選択です</EmptyTitle>
          <EmptyDescription>
            ダッシュボードは見出しの右の切替、そのほかの画面は対象リポジトリのパネル(狭い幅では「選択を変更」)から
            Namespace を1つ選択してください。選択はすべての画面に適用されます。
          </EmptyDescription>
        </EmptyHeader>
      )}
    </Empty>
  )
}
