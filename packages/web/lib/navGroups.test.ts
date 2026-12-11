import { WRITE_OPERATION_LABELS } from "@git-bulk-maestro/core"
import { describe, expect, it } from "vitest"
import {
  bulkOperationHref,
  displayNavLabel,
  NAV_GROUPS,
  navItemOf,
} from "./navGroups"

interface FileSystem {
  existsSync: (path: URL) => boolean
  readdirSync: (path: URL) => string[]
  readFileSync: (path: URL, encoding: "utf8") => string
}

// Web の型の環境は Node の型を持たない(`tsconfig.json` の `lib` と `@types`)。テストの中だけ
// Node の `fs` を使うため、モジュール名を値で渡して読み込み、使う関数の型をここで書く。
async function loadFileSystem(): Promise<FileSystem> {
  const moduleName = "node:fs"
  return import(moduleName)
}

const APP_DIRECTORY = new URL("../app/", import.meta.url)

function pageFileOf(href: string): URL {
  return new URL(href === "/" ? "page.tsx" : `.${href}/page.tsx`, APP_DIRECTORY)
}

const navItems = NAV_GROUPS.flatMap((group) => group.items)

const REPOSITORY_ROOT = new URL("../../../", import.meta.url)

function readRepositoryFile(fs: FileSystem, path: string): string {
  return fs.readFileSync(new URL(path, REPOSITORY_ROOT), "utf8")
}

/** 「画面と CLI の対応」の表のうち、Web の欄がその href だけの行の Web の状態。 */
function webStatesOf(requirements: string, href: string): string[] {
  const section = requirements
    .split(/^## /m)
    .find((part) => part.startsWith("画面と CLI の対応"))
  const cellsOfRows = (section ?? "")
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => line.split("|").map((cell) => cell.trim()))
  return cellsOfRows
    .filter((cells) => cells[3] === `\`${href}\``)
    .map((cells) => cells[4] ?? "")
}

describe("NAV_GROUPS", () => {
  it("項目のリンク先には、すべて app の下に画面がある", async () => {
    const fs = await loadFileSystem()

    const missing = navItems
      .map((item) => item.href)
      .filter((href) => !fs.existsSync(pageFileOf(href)))

    expect(missing).toEqual([])
  })

  it("app の下の画面は、すべて項目のリンク先にある", async () => {
    const fs = await loadFileSystem()
    const hrefs = new Set(navItems.map((item) => item.href))

    const routes = [
      "/",
      ...fs
        .readdirSync(APP_DIRECTORY)
        .filter((name) => fs.existsSync(pageFileOf(`/${name}`)))
        .map((name) => `/${name}`),
    ]

    expect(routes.filter((route) => !hrefs.has(route))).toEqual([])
  })

  it("項目のリンク先には、すべて E2E のシナリオの移動がある", async () => {
    const fs = await loadFileSystem()
    const testsDirectory = new URL("packages/e2e/tests/", REPOSITORY_ROOT)
    const sources = [
      ...fs
        .readdirSync(testsDirectory)
        .map((name) => fs.readFileSync(new URL(name, testsDirectory), "utf8")),
      readRepositoryFile(fs, "packages/e2e/src/steps.ts"),
    ].join("\n")

    const missing = navItems
      .map((item) => item.href)
      .filter((href) => !sources.includes(`goto("${href}")`))

    expect(missing).toEqual([])
  })

  it("項目のリンク先には、すべて撮影の場面がある", async () => {
    const fs = await loadFileSystem()
    const screens = readRepositoryFile(fs, "packages/e2e/shots/screens.spec.ts")

    const missing = navItems
      .map((item) => item.href)
      .filter((href) => !screens.includes(`path: "${href}"`))

    expect(missing).toEqual([])
  })

  it("項目のリンク先は、すべて要件の対応表に実装済みとして載っている", async () => {
    const fs = await loadFileSystem()
    const requirements = readRepositoryFile(fs, "docs/requirements.md")

    const notImplemented = navItems
      .map((item) => item.href)
      .filter((href) => {
        const states = webStatesOf(requirements, href)
        return states.length === 0 || states.some((s) => s !== "実装済み")
      })

    expect(notImplemented).toEqual([])
  })

  it("書き込み操作の名前は、すべて「一括操作」の項目名と一致する", () => {
    // 進行状況はこの一致で実行した操作の画面を見分ける(`useExecutionProgress`)。
    const bulkLabels = NAV_GROUPS.filter(
      (group) => group.label === "一括操作",
    ).flatMap((group) => group.items.map((item) => item.label))

    expect(
      Object.values(WRITE_OPERATION_LABELS).filter(
        (label) => !bulkLabels.includes(label),
      ),
    ).toEqual([])
  })

  it("書き込み操作の名前は、種別ごとに重ならない", () => {
    // 前回の実行は、保存済みの履歴をこの名前で引く(`latestMatchingEntry`)。
    const labels = Object.values(WRITE_OPERATION_LABELS)

    expect(new Set(labels).size).toBe(labels.length)
  })
})

describe("bulkOperationHref", () => {
  it("書き込み操作の名前は、すべて操作の画面へのリンクを返す", () => {
    expect(
      Object.values(WRITE_OPERATION_LABELS).filter(
        (label) => bulkOperationHref(label) === undefined,
      ),
    ).toEqual([])
    expect(bulkOperationHref("タグ作成")).toBe("/tag")
  })

  it("知らない操作名は undefined", () => {
    expect(bulkOperationHref("存在しない操作")).toBeUndefined()
  })
})

describe("displayNavLabel", () => {
  const changeRequest = navItemOf("change-request")

  it("表示語を持つ項目は、接続中のプラットフォームの語に替える", () => {
    expect(displayNavLabel(changeRequest, "github")).toBe("プルリクエスト作成")
    expect(displayNavLabel(changeRequest, "gitlab")).toBe("MR作成")
  })

  it("未接続のときは中立の項目名のまま", () => {
    expect(displayNavLabel(changeRequest, undefined)).toBe("変更リクエスト作成")
  })

  it("表示語を持たない項目は、接続先によらず項目名のまま", () => {
    expect(displayNavLabel(navItemOf("tag-create"), "gitlab")).toBe("タグ作成")
  })

  it("表示語を持つ項目の項目名は、操作名と同じ中立語のまま", () => {
    expect(changeRequest.label).toBe(
      WRITE_OPERATION_LABELS["create-change-request"],
    )
  })
})
