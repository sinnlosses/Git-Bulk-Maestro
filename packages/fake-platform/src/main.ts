import { startFakePlatform } from "./server"

// デモで毎回同じ接続先を使えるよう、既定のポートは固定にする(テストは空きポートで起動する)。
const DEFAULT_PORT = 4010

function portFromEnv(value: string | undefined): number {
  if (value === undefined) return DEFAULT_PORT
  const port = Number(value)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`FAKE_PLATFORM_PORT の値が不正です: "${value}"`)
  }
  return port
}

const platform = await startFakePlatform({
  port: portFromEnv(process.env.FAKE_PLATFORM_PORT),
})

const connection = (kind: "github" | "gitlab") =>
  [
    `  GBM_PLATFORM=${kind}`,
    `  GBM_HOST=${platform.baseUrlOf(kind)}`,
    `  GBM_TOKEN=${platform.token}`,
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
