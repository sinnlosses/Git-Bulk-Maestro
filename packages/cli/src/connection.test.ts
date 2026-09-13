import { describe, expect, it } from "vitest"
import {
  ConnectionConfigError,
  type ConnectionFileConfig,
  resolveConnection,
} from "./connection"

const CONFIG_FILE_PATH = "/fake-home/.config/gbm/config.json"

function resolve(
  file: ConnectionFileConfig | undefined,
  env: Partial<Record<"GBM_PLATFORM" | "GBM_HOST" | "GBM_TOKEN", string>> = {},
) {
  return resolveConnection({
    configFilePath: CONFIG_FILE_PATH,
    readConfigFile: () => file,
    env,
  })
}

describe("resolveConnection", () => {
  it("設定ファイルだけで解決できる", () => {
    const connection = resolve({
      platform: "github",
      host: "https://api.github.com",
      token: "gh-token",
    })

    expect(connection).toEqual({
      endpoint: { kind: "github", baseUrl: "https://api.github.com" },
      token: "gh-token",
    })
  })

  it("環境変数だけで解決できる", () => {
    const connection = resolve(undefined, {
      GBM_PLATFORM: "gitlab",
      GBM_HOST: "https://gitlab.example.com",
      GBM_TOKEN: "gl-token",
    })

    expect(connection).toEqual({
      endpoint: { kind: "gitlab", baseUrl: "https://gitlab.example.com" },
      token: "gl-token",
    })
  })

  it("環境変数が設定ファイルを上書きする", () => {
    const connection = resolve(
      {
        platform: "github",
        host: "https://api.github.com",
        token: "file-token",
      },
      {
        GBM_HOST: "https://github.example.com/api/v3",
        GBM_TOKEN: "env-token",
      },
    )

    expect(connection).toEqual({
      endpoint: {
        kind: "github",
        baseUrl: "https://github.example.com/api/v3",
      },
      token: "env-token",
    })
  })

  it("種別・ホスト・トークンのいずれかが欠けていると案内付きのエラーになる", () => {
    expect(() =>
      resolve({ platform: "github", host: "https://api.github.com" }),
    ).toThrow(ConnectionConfigError)

    try {
      resolve({ platform: "github", host: "https://api.github.com" })
      throw new Error("ここには来ないはず")
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectionConfigError)
      const message = error instanceof Error ? error.message : ""
      expect(message).toContain("アクセストークン")
      expect(message).toContain(CONFIG_FILE_PATH)
      expect(message).toContain("GBM_PLATFORM")
      expect(message).toContain("GBM_HOST")
      expect(message).toContain("GBM_TOKEN")
    }
  })

  it("設定ファイルが無くても環境変数だけで揃っていればエラーにならない", () => {
    expect(() =>
      resolve(undefined, {
        GBM_PLATFORM: "github",
        GBM_HOST: "https://api.github.com",
        GBM_TOKEN: "gh-token",
      }),
    ).not.toThrow()
  })

  it("環境変数 GBM_PLATFORM に github/gitlab 以外を渡すとエラーになる", () => {
    expect(() =>
      resolve(undefined, {
        GBM_PLATFORM: "bitbucket",
        GBM_HOST: "https://api.example.com",
        GBM_TOKEN: "token",
      }),
    ).toThrowError(/bitbucket/)
  })

  it("設定ファイルの platform に不正な値があるとエラーになる", () => {
    expect(() =>
      resolve({
        platform: "bitbucket",
        host: "https://api.example.com",
        token: "token",
      }),
    ).toThrowError(/bitbucket/)
  })
})
