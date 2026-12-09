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
  KeyRoundIcon,
  Loader2Icon,
  LockIcon,
  XCircleIcon,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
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

// 種別の選択肢に添える1行。どちらもセルフホストを含むので、URL からは判定しない
// (`docs/glossary.md`「ホスト」)。
const PLATFORM_NOTE: Readonly<Record<PlatformKind, string>> = {
  github: "GitHub.com / GitHub Enterprise Server",
  gitlab: "GitLab.com / セルフホストの GitLab",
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
  const guidance =
    test.status === "failure" ? failureGuidance(test.error.kind) : undefined

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="接続設定"
        lead="一括操作の対象にする GitHub / GitLab への接続を1つだけ設定します。切り替えは、ここで上書き保存すると反映されます。"
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,44rem)_20rem]">
        <form
          className="rounded-xl border bg-card text-card-foreground"
          aria-label="接続設定"
          onSubmit={(event) => {
            event.preventDefault()
            if (canSubmit) save()
          }}
        >
          <div className="flex flex-col gap-6 p-4 md:p-6">
            <div className="flex flex-col gap-2.5">
              <span id="platform-kind-label" className="text-sm font-medium">
                プラットフォーム種別
              </span>
              <RadioGroup
                aria-labelledby="platform-kind-label"
                className="grid gap-3 sm:grid-cols-2"
                value={kind ?? ""}
                onValueChange={(value) => {
                  if (isPlatformKind(value)) setKind(value)
                }}
              >
                {PLATFORM_OPTIONS.map((option) => (
                  <Label
                    key={option}
                    htmlFor={`platform-kind-${option}`}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 font-normal transition-colors hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                  >
                    <RadioGroupItem
                      value={option}
                      id={`platform-kind-${option}`}
                      className="mt-0.5"
                    />
                    <span className="flex flex-col gap-1">
                      <span className="text-sm font-medium">
                        {platformLabel(option)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {PLATFORM_NOTE[option]}
                      </span>
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            </div>

            <div className="flex flex-col gap-2.5">
              <Label htmlFor="connection-host">ホスト URL</Label>
              <Input
                id="connection-host"
                type="text"
                className="font-mono"
                value={host}
                onChange={(event) => setHost(event.target.value)}
                placeholder={hostPlaceholder(kind)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            <div className="flex flex-col gap-2.5">
              <Label htmlFor="connection-token">アクセストークン</Label>
              <Input
                id="connection-token"
                type="password"
                className="font-mono"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-describedby="connection-token-hint"
              />
              <p
                id="connection-token-hint"
                className="text-xs text-muted-foreground"
              >
                個人アクセストークンを使います。操作はプラットフォーム上であなたの名前で記録されます。
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t px-4 py-3 md:px-6">
            {saved && (
              <span
                className="flex items-center gap-1.5 text-sm text-success"
                role="status"
              >
                <CheckIcon className="size-4" aria-hidden="true" />
                保存しました
              </span>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2.5">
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
              <Button type="submit" disabled={!canSubmit}>
                保存する
              </Button>
            </div>
          </div>
        </form>

        <aside className="flex flex-col gap-4" aria-label="接続の補足">
          {test.status === "success" && (
            <Alert className="border-success/40 bg-success/5">
              <CheckCircle2Icon className="text-success" aria-hidden="true" />
              <AlertTitle className="text-success">
                接続に成功しました
              </AlertTitle>
              <AlertDescription>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">ユーザー</dt>
                  <dd className="text-foreground">{test.result.username}</dd>
                  {test.result.scopes !== undefined && (
                    <>
                      <dt className="text-muted-foreground">スコープ</dt>
                      <dd className="font-mono text-xs text-foreground">
                        {test.result.scopes.join(", ")}
                      </dd>
                    </>
                  )}
                  {test.result.expiresAt !== undefined && (
                    <>
                      <dt className="text-muted-foreground">有効期限</dt>
                      <dd className="text-foreground">
                        {test.result.expiresAt}
                      </dd>
                    </>
                  )}
                </dl>
              </AlertDescription>
            </Alert>
          )}

          {test.status === "failure" && (
            <Alert
              variant="destructive"
              className="border-destructive/40 bg-destructive/5"
            >
              <XCircleIcon aria-hidden="true" />
              <AlertTitle>接続に失敗しました</AlertTitle>
              <AlertDescription>
                <p>{test.error.message}</p>
                {guidance !== undefined && (
                  <p className="text-muted-foreground">{guidance}</p>
                )}
              </AlertDescription>
            </Alert>
          )}

          <section className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-4 text-sm">
            <h2 className="flex items-center gap-2 font-medium">
              <LockIcon
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              トークンの保存先
            </h2>
            <p className="text-muted-foreground">
              トークンはこの端末のブラウザにのみ保存され、サーバーには送信されません。共用の端末では、使い終わったら接続設定を消してください。
            </p>
          </section>

          {scopeNotes.length > 0 && (
            <section className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-4 text-sm">
              <h2 className="flex items-center gap-2 font-medium">
                <KeyRoundIcon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                必要なスコープの目安
              </h2>
              <ul className="flex flex-col gap-1.5">
                {scopeNotes.map((scope) => (
                  <li
                    key={scope}
                    className="rounded-md border bg-background px-2 py-1 font-mono text-xs leading-relaxed"
                  >
                    {scope}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                スコープが足りなくても保存はできます。実際の操作のときに権限不足として失敗します。
              </p>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
