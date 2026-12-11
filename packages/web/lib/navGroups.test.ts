import { WRITE_OPERATION_LABELS } from "@git-bulk-maestro/core"
import { describe, expect, it } from "vitest"
import { displayNavLabel, NAV_GROUPS, navItemOf } from "./navGroups"

interface FileSystem {
  existsSync: (path: URL) => boolean
  readdirSync: (path: URL) => string[]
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
