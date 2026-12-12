import { describe, expect, it } from "vitest"
import { parseJson } from "../../lib/storage"
import {
  describeSelectionChange,
  deselectRepositories,
  diffSelection,
  filterByName,
  isPreviewStale,
  markAllKnown,
  newRepositories,
  repositorySelectionSchema,
  resolveSelection,
  selectRepositories,
  toggleRepository,
} from "./selection"

const parseStored = (raw: string) => parseJson(raw, repositorySelectionSchema)

describe("保存された選択の読み込み", () => {
  it("壊れた値・古い形は未記憶として扱う", () => {
    expect(parseStored("{")).toBeUndefined()
    expect(parseStored("null")).toBeUndefined()
    expect(parseStored('{"selected":["a/x"]}')).toBeUndefined()
    expect(parseStored('{"selected":[1],"known":[]}')).toBeUndefined()
  })

  it("正しい値を読む", () => {
    expect(parseStored('{"selected":["a/x"],"known":["a/x"]}')).toEqual({
      selected: ["a/x"],
      known: ["a/x"],
    })
  })
})

describe("resolveSelection", () => {
  const current = ["a/x", "a/y", "a/z"]

  it("記憶が無ければ全選択で、新規は無い", () => {
    const resolved = resolveSelection(undefined, current)
    expect(resolved.selected).toEqual(current)
    expect(newRepositories(resolved, current)).toEqual([])
  })

  it("増えたリポジトリは選択せず、新規として数える", () => {
    const resolved = resolveSelection(
      { selected: ["a/x"], known: ["a/x", "a/y"] },
      current,
    )
    expect(resolved.selected).toEqual(["a/x"])
    expect(newRepositories(resolved, current)).toEqual(["a/z"])
  })

  it("無くなったリポジトリは選択からも確認済みからも外す", () => {
    const resolved = resolveSelection(
      { selected: ["a/x", "a/gone"], known: ["a/x", "a/gone"] },
      ["a/x"],
    )
    expect(resolved).toEqual({ selected: ["a/x"], known: ["a/x"] })
  })

  it("パネルを閉じると新規は既知になり、選択は変わらない", () => {
    const resolved = resolveSelection(
      { selected: ["a/x"], known: ["a/x"] },
      current,
    )
    const closed = markAllKnown(resolved, current)
    expect(newRepositories(closed, current)).toEqual([])
    expect(closed.selected).toEqual(["a/x"])
  })
})

describe("選択の操作", () => {
  const base = { selected: ["a/x"], known: ["a/x", "a/y"] }

  it("トグルで選択と解除を行き来する", () => {
    const on = toggleRepository(base, "a/y")
    expect(on.selected).toEqual(["a/x", "a/y"])
    expect(toggleRepository(on, "a/x").selected).toEqual(["a/y"])
  })

  it("すべて選択・すべて解除は渡したものだけに効く", () => {
    expect(selectRepositories(base, ["a/y", "a/x"]).selected).toEqual([
      "a/x",
      "a/y",
    ])
    expect(deselectRepositories(base, ["a/y"]).selected).toEqual(["a/x"])
    expect(deselectRepositories(base, ["a/x"]).selected).toEqual([])
  })
})

describe("filterByName", () => {
  it("大文字小文字と前後の空白を無視して部分一致する", () => {
    const paths = ["acme/Api-Gateway", "acme/web"]
    expect(filterByName(paths, "  GATE ")).toEqual(["acme/Api-Gateway"])
    expect(filterByName(paths, "")).toEqual(paths)
  })
})

describe("プレビューが古いか", () => {
  it("追加と除外を差として返す", () => {
    const diff = diffSelection(["a/x", "a/y"], ["a/y", "a/z"])
    expect(diff).toEqual({ added: ["a/z"], removed: ["a/x"] })
    expect(isPreviewStale(diff)).toBe(true)
  })

  it("変更の内容は、追加と除外の件数と名前で言う", () => {
    expect(
      describeSelectionChange({ added: ["a/search-indexer"], removed: [] }),
    ).toBe("追加 1 件: search-indexer")
    expect(
      describeSelectionChange({
        added: ["a/p", "a/q", "a/r", "a/s"],
        removed: ["a/x"],
      }),
    ).toBe("追加 4 件: p・q・r ほか 1 件、除外 1 件: x")
  })

  it("並びが変わっただけなら古くない", () => {
    expect(isPreviewStale(diffSelection(["a/x", "a/y"], ["a/y", "a/x"]))).toBe(
      false,
    )
  })
})
