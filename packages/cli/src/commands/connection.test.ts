import {
  ConnectionError,
  type ConnectionFailureKind,
  type ConnectionIdentity,
  connectionFailureGuidance,
} from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { exitCodeOf } from "../exitCode"
import { runConnectionTest } from "./connection"

const TOKEN_MARKER = "secret-token-marker"

const ENDPOINT = { kind: "github", baseUrl: "https://git.test/api" } as const

function adapterOf(identity: ConnectionIdentity) {
  return { verifyConnection: vi.fn(async () => identity) }
}

let logSpy: ReturnType<typeof vi.spyOn>
let errorSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined)
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

function printed(): string {
  return logSpy.mock.calls.map((call: unknown[]) => String(call[0])).join("\n")
}

function rowTexts(): string[][] {
  return printed()
    .split("\n")
    .map((line) => line.trimEnd().split(/ {2,}/))
}

describe("runConnectionTest の表", () => {
  it("種別・ホスト・ユーザー名と、取得できたスコープ・有効期限を出す", async () => {
    const code = await runConnectionTest(
      adapterOf({
        username: "alice",
        scopes: ["repo", "workflow"],
        expiresAt: "2026-12-31T00:00:00Z",
      }),
      ENDPOINT,
      { json: false },
    )

    expect(code).toBe(0)
    expect(rowTexts()).toEqual([
      ["項目", "値"],
      ["プラットフォーム", "GitHub"],
      ["ホスト", "https://git.test/api"],
      ["ユーザー名", "alice"],
      ["スコープ", "repo, workflow"],
      ["有効期限", "2026-12-31T00:00:00Z"],
    ])
  })

  it("スコープと有効期限が取れないときは、その行を出さない", async () => {
    await runConnectionTest(
      adapterOf({ username: "alice", scopes: undefined, expiresAt: undefined }),
      ENDPOINT,
      { json: false },
    )

    expect(printed()).not.toContain("スコープ")
    expect(printed()).not.toContain("有効期限")
    expect(printed()).toContain("alice")
  })
})

describe("runConnectionTest の --json", () => {
  it("platform・host・username・scopes・expiresAt を出し、取れない値は null", async () => {
    await runConnectionTest(
      adapterOf({ username: "alice", scopes: undefined, expiresAt: undefined }),
      ENDPOINT,
      { json: true },
    )

    expect(JSON.parse(printed())).toEqual({
      platform: "github",
      host: "https://git.test/api",
      username: "alice",
      scopes: null,
      expiresAt: null,
    })
  })

  it("取れた値はそのまま出す", async () => {
    await runConnectionTest(
      adapterOf({
        username: "alice",
        scopes: ["repo"],
        expiresAt: "2026-12-31T00:00:00Z",
      }),
      ENDPOINT,
      { json: true },
    )

    expect(JSON.parse(printed())).toMatchObject({
      scopes: ["repo"],
      expiresAt: "2026-12-31T00:00:00Z",
    })
  })
})

describe("アクセストークン", () => {
  it("表にも --json にも出さない", async () => {
    const connection = { endpoint: ENDPOINT, token: TOKEN_MARKER }
    const adapter = adapterOf({
      username: "alice",
      scopes: ["repo"],
      expiresAt: undefined,
    })

    await runConnectionTest(adapter, connection.endpoint, { json: false })
    await runConnectionTest(adapter, connection.endpoint, { json: true })

    expect(printed()).not.toContain(TOKEN_MARKER)
  })
})

describe("接続の失敗", () => {
  const kinds: ConnectionFailureKind[] = [
    "unauthorized",
    "unreachable",
    "rateLimited",
    "unknown",
  ]

  it.each(kinds)(
    "%s は、標準エラーに文面(と案内)を出して終了コード 1",
    async (kind) => {
      const error = new ConnectionError(
        kind === "rateLimited"
          ? "レートリミットに達しました(時間をおいて再実行してください)"
          : `失敗: ${kind}`,
        kind,
      )
      const adapter = {
        verifyConnection: vi.fn(async (): Promise<ConnectionIdentity> => {
          throw error
        }),
      }

      const code = await exitCodeOf(() =>
        runConnectionTest(adapter, ENDPOINT, { json: false }),
      )

      expect(code).toBe(1)
      const lines = errorSpy.mock.calls.map((call: unknown[]) =>
        String(call[0]),
      )
      const guidance = connectionFailureGuidance(kind)
      expect(lines).toEqual(
        guidance === undefined ? [error.message] : [error.message, guidance],
      )
      expect(logSpy).not.toHaveBeenCalled()
    },
  )
})
