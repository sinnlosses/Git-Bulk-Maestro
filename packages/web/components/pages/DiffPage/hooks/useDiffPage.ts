"use client"

import {
  buildDiffCsv,
  buildDiffMarkdown,
  computeDiffRow,
  type DiffRow,
  isDiffChanged,
  type Namespace,
  type RefSpec,
} from "@git-bulk-maestro/core"
import { useCallback, useEffect, useState } from "react"
import type {
  BulkReadResult,
  BulkReadSelection,
  BulkReadState,
} from "../../../../features/bulkRead"
import { useBulkRead } from "../../../../features/bulkRead"
import { useConnection } from "../../../../features/connection"
import { useNamespace } from "../../../../features/namespace"
import { downloadTextFile } from "../../../../lib/download"

/** 入力欄で選べる ref の指定の種類。名前の指定だけが名前の入力を持つ。 */
export type RefKind = RefSpec["kind"]

export const REF_KINDS: readonly RefKind[] = ["default", "latest-tag", "name"]

/** 取得を始めた時点の入力の控え。表示と書き出しはこの値を使い、入力欄の現在値は使わない。 */
export interface DiffSnapshot {
  base: RefSpec
  head: RefSpec
}

export type DiffReportState = BulkReadState<
  BulkReadResult<DiffRow, DiffSnapshot>
>

export type CopyStatus = "idle" | "copied" | "failed"

/** 比較元・比較先のどちらか一方の入力欄。 */
export interface RefInput {
  kind: RefKind
  setKind: (kind: RefKind) => void
  name: string
  setName: (name: string) => void
  /** 最新タグの名前に含む文字列。空なら文字列なしの最新タグ。 */
  contains: string
  setContains: (contains: string) => void
  /** 名前の指定で名前が空のとき、その旨。 */
  error: string | undefined
}

export type DiffPageState =
  | { status: "connection-required" }
  | { status: "namespace-required" }
  | {
      status: "ready"
      namespace: Namespace
      base: RefInput
      head: RefInput
      canBuildReport: boolean
      buildReport: () => void
      report: DiffReportState
      /** 対象リポジトリの選択。レポートを作れるかと、選択外の行。 */
      selection: BulkReadSelection
      changedOnly: boolean
      setChangedOnly: (value: boolean) => void
      /** 表に出す行。「差分ありだけを表示」のときは、差分が無い行と比較できない行を除く。 */
      visibleOutcomes: BulkReadResult<
        DiffRow,
        DiffSnapshot
      >["report"]["outcomes"]
      isOpen: (path: string) => boolean
      toggleOpen: (path: string) => void
      copyStatus: CopyStatus
      copyMarkdown: () => void
      downloadMarkdown: () => void
      downloadCsv: () => void
    }

const NAME_REQUIRED = "名前を入力してください"

function specOf(
  kind: RefKind,
  name: string,
  contains: string,
): RefSpec | undefined {
  switch (kind) {
    case "default":
      return { kind }
    case "latest-tag": {
      const trimmed = contains.trim()
      return trimmed === "" ? { kind } : { kind, contains: trimmed }
    }
    case "name": {
      const trimmed = name.trim()
      return trimmed === "" ? undefined : { kind, name: trimmed }
    }
  }
}

function useRefInput(
  initial: RefKind,
  onChange: () => void,
): { input: RefInput; spec: RefSpec | undefined } {
  const [kind, setKindState] = useState<RefKind>(initial)
  const [name, setNameState] = useState("")
  const [contains, setContainsState] = useState("")

  const setKind = useCallback(
    (value: RefKind) => {
      setKindState(value)
      onChange()
    },
    [onChange],
  )
  const setName = useCallback(
    (value: string) => {
      setNameState(value)
      onChange()
    },
    [onChange],
  )
  const setContains = useCallback(
    (value: string) => {
      setContainsState(value)
      onChange()
    },
    [onChange],
  )

  const spec = specOf(kind, name, contains)
  return {
    input: {
      kind,
      setKind,
      name,
      setName,
      contains,
      setContains,
      error: kind === "name" && spec === undefined ? NAME_REQUIRED : undefined,
    },
    spec,
  }
}

export function useDiffPage(): DiffPageState {
  const { connection } = useConnection()
  const { selected } = useNamespace()

  const [changedOnly, setChangedOnly] = useState(false)
  const [openPaths, setOpenPaths] = useState<ReadonlySet<string>>(new Set())
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle")

  // 結果に紐づく表示の状態(行の開閉・絞り込み・コピーの結果)を、結果と一緒に捨てる。
  const resetView = useCallback(() => {
    setChangedOnly(false)
    setOpenPaths(new Set())
    setCopyStatus("idle")
  }, [])

  const bulk = useBulkRead<DiffRow, DiffSnapshot>(resetView)
  const { discard } = bulk

  // 入力を変えたら、控えと入力欄が食い違う結果を残さない。
  const base = useRefInput("latest-tag", discard)
  const head = useRefInput("default", discard)

  // 選択を変えたら結果を捨てる(書き込み操作の帯ではなく、破棄で表す)。
  const selectionChanged = bulk.selection.change !== undefined
  useEffect(() => {
    if (selectionChanged) discard()
  }, [selectionChanged, discard])

  const toggleOpen = useCallback((path: string) => {
    setOpenPaths((paths) => {
      const next = new Set(paths)
      if (!next.delete(path)) next.add(path)
      return next
    })
  }, [])

  if (connection === undefined) return { status: "connection-required" }
  if (selected === undefined) return { status: "namespace-required" }

  const report = bulk.state
  const canBuildReport =
    report.status !== "loading" &&
    bulk.selection.blockedReason === undefined &&
    base.spec !== undefined &&
    head.spec !== undefined

  const buildReport = () => {
    const baseSpec = base.spec
    const headSpec = head.spec
    if (baseSpec === undefined || headSpec === undefined) return
    bulk.start({
      snapshot: { base: baseSpec, head: headSpec },
      readRow: (adapter, repository, defaultBranch) =>
        computeDiffRow(adapter, repository, defaultBranch, baseSpec, headSpec),
    })
  }

  const markdown = () =>
    report.status === "ready"
      ? buildDiffMarkdown(report.report.outcomes, {
          base: report.base,
          head: report.head,
        })
      : undefined

  const visibleOutcomes =
    report.status === "ready"
      ? report.report.outcomes.filter(
          (outcome) =>
            !changedOnly ||
            outcome.status === "rejected" ||
            isDiffChanged(outcome.value),
        )
      : []

  return {
    status: "ready",
    namespace: selected,
    base: base.input,
    head: head.input,
    canBuildReport,
    buildReport,
    report,
    selection: bulk.selection,
    changedOnly,
    setChangedOnly,
    visibleOutcomes,
    isOpen: (path) => openPaths.has(path),
    toggleOpen,
    copyStatus,
    copyMarkdown: () => {
      const text = markdown()
      if (text === undefined) return
      // 安全でない文脈では `navigator.clipboard` が無いので、同期の例外も失敗に含める。
      Promise.resolve()
        .then(() => navigator.clipboard.writeText(text))
        .then(
          () => setCopyStatus("copied"),
          () => setCopyStatus("failed"),
        )
    },
    downloadMarkdown: () => {
      const text = markdown()
      if (text !== undefined) {
        downloadTextFile("gbm-diff.md", "text/markdown", text)
      }
    },
    downloadCsv: () => {
      if (report.status === "ready") {
        downloadTextFile(
          "gbm-diff.csv",
          "text/csv",
          buildDiffCsv(report.report.outcomes),
        )
      }
    },
  }
}
