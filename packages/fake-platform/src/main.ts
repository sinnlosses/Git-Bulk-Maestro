import { z } from "zod"
import { startFakePlatform } from "./server"

// デモで毎回同じ接続先を使えるよう、既定のポートは固定にする(テストは空きポートで起動する)。
const DEFAULT_PORT = 4010

const portSchema = z.coerce.number().int().min(0).max(65535)

function portFromEnv(value: string | undefined): number {
  if (value === undefined) return DEFAULT_PORT
  const port = portSchema.safeParse(value)
  if (!port.success) {
    throw new Error(`FAKE_PLATFORM_PORT の値が不正です: "${value}"`)
  }
  return port.data
}

const platform = await startFakePlatform({
  port: portFromEnv(process.env.FAKE_PLATFORM_PORT),
})

const connection = (kind: "github" | "gitlab") =>
  [
    `  GCON_PLATFORM=${kind}`,
    `  GCON_HOST=${platform.baseUrlOf(kind)}`,
    `  GCON_TOKEN=${platform.token}`,
  ].join("\n")

console.log(
  [
    `偽プラットフォームを ${platform.url} で起動しました(Ctrl+C で止めます)。`,
    "",
    "GitHub 互換で接続する値:",
    connection("github"),
    "",
    "GitLab 互換で接続する値:",
    connection("gitlab"),
    "",
    `制御用の口: ${platform.url}/_control(POST /reset で初期状態に戻す)`,
  ].join("\n"),
)

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    platform.close().then(
      () => process.exit(0),
      () => process.exit(1),
    )
  })
}
