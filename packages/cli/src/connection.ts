import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import type { Connection, PlatformKind } from "@git-bulk-maestro/core"

/** `~/.config/gbm/config.json` の想定シェイプ。値の検証はしない(素通しの文字列)。 */
export interface ConnectionFileConfig {
  platform?: string
  host?: string
  token?: string
}

/** 接続解決に使う環境変数。`process.env` そのものではなく必要な3つだけを渡す。 */
export type ConnectionEnv = Readonly<
  Partial<Record<"GBM_PLATFORM" | "GBM_HOST" | "GBM_TOKEN", string>>
>

/**
 * 接続を解決できないときに投げる例外。
 *
 * メッセージには、何が足りないか・どう設定すればよいか(設定ファイルの場所と環境変数名)を
 * 含める。CLI はこれを捕まえてそのままメッセージを表示し、対話的に設定を作りには行かない。
 */
export class ConnectionConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ConnectionConfigError"
  }
}

const PLATFORM_KINDS: readonly PlatformKind[] = ["github", "gitlab"]

function isPlatformKind(value: string): value is PlatformKind {
  return PLATFORM_KINDS.some((kind) => kind === value)
}

/**
 * `platform` の生の値を検証する。`source` はエラーメッセージ用の由来の説明
 * (「環境変数 GBM_PLATFORM」「設定ファイルの platform」)。
 */
function parsePlatformKind(value: string, source: string): PlatformKind {
  if (isPlatformKind(value)) return value
  throw new ConnectionConfigError(
    `${source}の値が不正です: "${value}"(指定できるのは "github" か "gitlab" のみです)`,
  )
}

function buildMissingConnectionMessage(
  missing: readonly string[],
  configFilePath: string,
): string {
  return [
    `接続情報を解決できません(不足: ${missing.join("、")})。`,
    "次のいずれかで設定してください:",
    `  - 設定ファイル ${configFilePath} に次の形で書く:`,
    '    { "platform": "github" | "gitlab", "host": "https://...", "token": "..." }',
    "  - 環境変数 GBM_PLATFORM / GBM_HOST / GBM_TOKEN を設定する" +
      "(設定ファイルより優先されます)",
  ].join("\n")
}

export interface ResolveConnectionDeps {
  /** エラーメッセージの案内にだけ使う、設定ファイルの絶対パス。 */
  configFilePath: string
  /** 設定ファイルの内容。ファイルが無い場合は undefined を返す(それ自体はエラーにしない)。 */
  readConfigFile: () => ConnectionFileConfig | undefined
  env: ConnectionEnv
}

/**
 * 設定ファイルと環境変数から接続を組み立てる。環境変数が設定ファイルを上書きする。
 * 種別・ホスト・トークンのいずれかが欠けている場合は `ConnectionConfigError` を投げる。
 */
export function resolveConnection(deps: ResolveConnectionDeps): Connection {
  const file = deps.readConfigFile() ?? {}
  const env = deps.env

  const platformRaw = env.GBM_PLATFORM ?? file.platform
  const platformSource =
    env.GBM_PLATFORM !== undefined
      ? "環境変数 GBM_PLATFORM"
      : "設定ファイルの platform"
  const platform =
    platformRaw === undefined
      ? undefined
      : parsePlatformKind(platformRaw, platformSource)

  const host = env.GBM_HOST ?? file.host
  const token = env.GBM_TOKEN ?? file.token

  const missing: string[] = []
  if (platform === undefined) missing.push("プラットフォーム種別")
  if (host === undefined) missing.push("ホスト URL")
  if (token === undefined) missing.push("アクセストークン")

  if (platform === undefined || host === undefined || token === undefined) {
    throw new ConnectionConfigError(
      buildMissingConnectionMessage(missing, deps.configFilePath),
    )
  }

  return {
    endpoint: { kind: platform, baseUrl: host },
    token,
  }
}

/**
 * 設定ファイルのパス。`XDG_CONFIG_HOME` が設定されていればそれを基準にし、
 * 無ければ `~/.config` を使う。
 */
export function resolveConfigFilePath(params: {
  xdgConfigHome: string | undefined
  homeDir: string
}): string {
  const configHome = params.xdgConfigHome ?? join(params.homeDir, ".config")
  return join(configHome, "gbm", "config.json")
}

function isFileNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  )
}

/**
 * 設定ファイルを実際に読む。ファイルが無いことはエラーにせず `undefined` を返す。
 * 中身が JSON オブジェクトでない場合や、JSON として壊れている場合は例外を投げる。
 */
export function readConnectionConfigFile(params: {
  configFilePath: string
}): ConnectionFileConfig | undefined {
  let content: string
  try {
    content = readFileSync(params.configFilePath, "utf8")
  } catch (error) {
    if (isFileNotFoundError(error)) return undefined
    throw error
  }

  const parsed = JSON.parse(content)
  if (typeof parsed !== "object" || parsed === null) {
    throw new ConnectionConfigError(
      `設定ファイル ${params.configFilePath} の中身がオブジェクトではありません`,
    )
  }

  return {
    platform: typeof parsed.platform === "string" ? parsed.platform : undefined,
    host: typeof parsed.host === "string" ? parsed.host : undefined,
    token: typeof parsed.token === "string" ? parsed.token : undefined,
  }
}

/**
 * 実行環境(実ファイル・`process.env`)から接続を解決する。CLI の各コマンドはこれを呼ぶ。
 */
export function loadConnection(): Connection {
  const configFilePath = resolveConfigFilePath({
    xdgConfigHome: process.env.XDG_CONFIG_HOME,
    homeDir: homedir(),
  })

  return resolveConnection({
    configFilePath,
    readConfigFile: () => readConnectionConfigFile({ configFilePath }),
    env: {
      GBM_PLATFORM: process.env.GBM_PLATFORM,
      GBM_HOST: process.env.GBM_HOST,
      GBM_TOKEN: process.env.GBM_TOKEN,
    },
  })
}

/**
 * `loadConnection()` を呼び、失敗したら案内メッセージを表示してプロセスを終了する。
 * CLI は対話プロンプトを持たないため、コマンド側でこの関数を使えば接続不足時の扱いが揃う。
 */
export function loadConnectionOrExit(): Connection {
  try {
    return loadConnection()
  } catch (error) {
    if (error instanceof ConnectionConfigError) {
      console.error(error.message)
      process.exit(1)
    }
    throw error
  }
}
