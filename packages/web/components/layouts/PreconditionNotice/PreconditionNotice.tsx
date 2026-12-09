import { InfoIcon } from "lucide-react"
import Link from "next/link"
import { Alert, AlertDescription } from "@/components/ui/alert"

export interface PreconditionNoticeProps {
  status: "connection-required" | "namespace-required"
}

/**
 * 接続設定か対象 Namespace が欠けていて、画面の本体を出せないときの案内。
 * ダッシュボードと各操作画面が同じ文言で出す。
 */
export function PreconditionNotice({ status }: PreconditionNoticeProps) {
  return (
    <Alert className="max-w-2xl">
      <InfoIcon aria-hidden="true" />
      <AlertDescription>
        {status === "connection-required" ? (
          <p>
            接続設定がありません。
            <Link
              href="/connection"
              className="text-primary underline underline-offset-4"
            >
              接続設定
            </Link>
            から設定してください。
          </p>
        ) : (
          <p>
            対象の Namespace
            が未選択です。画面上部のヘッダーから選択してください。
          </p>
        )}
      </AlertDescription>
    </Alert>
  )
}
