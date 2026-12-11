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
  it("種別・パス・表示名の3列で出す", async () => {
    const code = await runNamespaceList(adapterOf(NAMESPACES), { json: false })

    expect(code).toBe(0)
    expect(
      printed()
        .split("\n")
        .map((line) => line.trimEnd().split(/ {2,}/)),
    ).toEqual([
      ["種別", "パス", "表示名"],
      ["organization", "acme", "Acme Inc."],
      ["user", "alice", "Alice"],
    ])
  })

  it("--json は { kind, path, label } の配列", async () => {
    await runNamespaceList(adapterOf(NAMESPACES), { json: true })

    expect(JSON.parse(printed())).toEqual(NAMESPACES)
  })

  it("0 件なら案内の1行を出して 0", async () => {
    const code = await runNamespaceList(adapterOf([]), { json: false })

    expect(code).toBe(0)
    expect(printed()).toBe("選べる Namespace がありません。")
  })
})
