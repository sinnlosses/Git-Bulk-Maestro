import { describe, expect, it } from "vitest"

interface FileSystem {
  readdirSync: (path: URL, options: { recursive: true }) => string[]
  readFileSync: (path: URL, encoding: "utf8") => string
}

// Web の型の環境は Node の型を持たない。テストの中だけ Node の `fs` を使うため、
// モジュール名を値で渡して読み込み、使う関数の型をここで書く。
async function loadFileSystem(): Promise<FileSystem> {
  const moduleName = "node:fs"
  return import(moduleName)
}

const SOURCE_DIRECTORIES = [
  new URL("../components/", import.meta.url),
  new URL("../app/", import.meta.url),
]

const EXTERNAL_LINK_FILE = "layouts/ExternalLink/ExternalLink.tsx"

describe("外部リンク", () => {
  it("target=_blank を持つのは ExternalLink の部品だけで、ほかは部品を使う", async () => {
    const fs = await loadFileSystem()

    const handWritten = SOURCE_DIRECTORIES.flatMap((directory) =>
      fs
        .readdirSync(directory, { recursive: true })
        .filter((file) => file.endsWith(".tsx"))
        .filter((file) => !file.endsWith(EXTERNAL_LINK_FILE))
        .filter((file) =>
          fs
            .readFileSync(new URL(file, directory), "utf8")
            .includes('target="_blank"'),
        )
        .map((file) => `${directory.pathname.split("/").slice(-2)[0]}/${file}`),
    )

    expect(handWritten).toEqual([])
  })
})
