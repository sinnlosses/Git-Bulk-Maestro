import {
  type ConnectionFailureKind,
  hostExample,
  type PlatformKind,
  platformLabel,
  requiredScopes,
} from "@git-bulk-maestro/core"
import {
  CheckCircle2Icon,
  CheckIcon,
  Loader2Icon,
  LockIcon,
  XCircleIcon,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { PageHeader } from "../../layouts/PageHeader"
import {
  PLATFORM_OPTIONS,
  type useConnectionPage,
} from "./hooks/useConnectionPage"

export interface PresentationalConnectionPageProps
  extends ReturnType<typeof useConnectionPage> {}

// プラットフォームごとに違う中身(ホストの例・必要スコープ)は core から引く。種別が未選択の
// あいだだけは画面の状態なので、ここで既定の見せ方を決める。
function hostPlaceholder(kind: PlatformKind | undefined): string {
  return kind === undefined ? "https://…" : hostExample(kind)
}

function requiredScopeNotes(kind: PlatformKind | undefined): readonly string[] {
  return kind === undefined ? [] : requiredScopes(kind)
}

function failureGuidance(kind: ConnectionFailureKind): string | undefined {
  switch (kind) {
    case "unauthorized":
      return "アクセストークンが正しいか、有効期限が切れていないかを確認してください。"
    case "unreachable":
      return "ホスト URL が正しいか、この端末からアクセスできるかを確認してください。"
    case "unknown":
      return undefined
  }
}

function isPlatformKind(value: string): value is PlatformKind {
  return (PLATFORM_OPTIONS as readonly string[]).includes(value)
}

export function PresentationalConnectionPage({
  kind,
  setKind,
  host,
  setHost,
  token,
  setToken,
  canSubmit,
  test,
  runTest,
  saved,
  save,
}: PresentationalConnectionPageProps) {
  const scopeNotes = requiredScopeNotes(kind)

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <PageHeader
        title="接続設定"
        lead="一括操作の対象にする GitHub / GitLab への接続を1つだけ設定する。切り替えは、ここで上書き保存すると反映される。"
      />

      <Alert>
        <LockIcon aria-hidden="true" />
        <AlertDescription>
          トークンはこの端末のブラウザにのみ保存され、サーバーには送信されません。
        </AlertDescription>
      </Alert>

      <Card className="gap-0 py-0 shadow-none">
        <CardContent className="p-5">
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => event.preventDefault()}
          >
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2.5 text-sm font-medium">
                プラットフォーム種別
              </legend>
              <RadioGroup
                className="flex gap-6"
                value={kind ?? ""}
                onValueChange={(value) => {
                  if (isPlatformKind(value)) setKind(value)
                }}
              >
                {PLATFORM_OPTIONS.map((option) => (
                  <div key={option} className="flex items-center gap-2">
                    <RadioGroupItem
                      value={option}
                      id={`platform-kind-${option}`}
                    />
                    <Label htmlFor={`platform-kind-${option}`}>
                      {platformLabel(option)}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>

            <div className="flex flex-col gap-2">
              <Label htmlFor="connection-host">ホスト URL</Label>
              <Input
                id="connection-host"
                type="text"
                className="bg-background"
                value={host}
                onChange={(event) => setHost(event.target.value)}
                placeholder={hostPlaceholder(kind)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="connection-token">アクセストークン</Label>
              <Input
                id="connection-token"
                type="password"
                className="bg-background"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            {scopeNotes.length > 0 && (
              <div className="flex flex-col gap-1.5 rounded-md border bg-background p-3.5 text-sm">
                <span className="font-medium">必要なスコープの目安</span>
                <ul className="list-disc pl-5 font-mono text-xs text-muted-foreground">
                  {scopeNotes.map((scope) => (
                    <li key={scope}>{scope}</li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  スコープが足りない場合でも保存はできる。実際に操作を行う際に権限不足として
                  失敗する。
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={runTest}
                disabled={!canSubmit || test.status === "testing"}
              >
                {test.status === "testing" && (
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                )}
                {test.status === "testing" ? "確認中…" : "接続テストを実行"}
              </Button>
              <Button type="button" onClick={save} disabled={!canSubmit}>
                保存する
              </Button>
              {saved && (
                <span className="flex items-center gap-1 text-sm text-success">
                  <CheckIcon className="size-4" aria-hidden="true" />
                  保存しました
                </span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {test.status === "success" && (
        <Alert className="border-success/50">
          <CheckCircle2Icon className="text-success" aria-hidden="true" />
          <AlertTitle className="text-success">接続に成功しました</AlertTitle>
          <AlertDescription>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">ユーザー</dt>
              <dd className="text-foreground">{test.result.username}</dd>
              {test.result.scopes !== undefined && (
                <>
                  <dt className="text-muted-foreground">スコープ</dt>
                  <dd className="font-mono text-foreground">
                    {test.result.scopes.join(", ")}
                  </dd>
                </>
              )}
              {test.result.expiresAt !== undefined && (
                <>
                  <dt className="text-muted-foreground">有効期限</dt>
                  <dd className="text-foreground">{test.result.expiresAt}</dd>
                </>
              )}
            </dl>
          </AlertDescription>
        </Alert>
      )}

      {test.status === "failure" && (
        <Alert variant="destructive">
          <XCircleIcon aria-hidden="true" />
          <AlertTitle>接続に失敗しました</AlertTitle>
          <AlertDescription>
            <p>{test.error.message}</p>
            {failureGuidance(test.error.kind) !== undefined && (
              <p className="text-muted-foreground">
                {failureGuidance(test.error.kind)}
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
