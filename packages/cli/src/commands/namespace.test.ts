import type { Namespace } from "@git-bulk-maestro/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { runNamespaceList } from "./namespace"

const NAMESPACES: Namespace[] = [
  { kind: "organization", path: "acme", label: "Acme Inc." },
  { kind: "user", path: "alice", label: "Alice" },
]

function adapterOf(namespaces: Namespace[]) {
  return { listNamespaces: vi.fn(async () => namespaces) }
}

let logSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

function printed(): string {
  return logSpy.mock.calls.map((call: unknown[]) => String(call[0])).join("\n")
}

describe("runNamespaceList", () => {
  it.each([
    ["github", "Organization"],
    ["gitlab", "グループ"],
  ] as const)(
    "%s の表は、種別を表示語で出す",
    async (kind, organizationLabel) => {
      const code = await runNamespaceList(adapterOf(NAMESPACES), kind, {
        json: false,
      })

      expect(code).toBe(0)
      expect(
        printed()
          .split("\n")
          .map((line) => line.trimEnd().split(/ {2,}/)),
      ).toEqual([
        ["種別", "パス", "表示名"],
        [organizationLabel, "acme", "Acme Inc."],
        ["ユーザー", "alice", "Alice"],
      ])
    },
  )

  it("--json の kind は内部の値のまま", async () => {
    await runNamespaceList(adapterOf(NAMESPACES), "gitlab", { json: true })

    expect(JSON.parse(printed())).toEqual(NAMESPACES)
  })

  it("0 件なら案内の1行を出して 0", async () => {
    const code = await runNamespaceList(adapterOf([]), "github", {
      json: false,
    })

    expect(code).toBe(0)
    expect(printed()).toBe("選べる Namespace がありません。")
  })
})
