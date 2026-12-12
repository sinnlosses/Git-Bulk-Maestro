"use client"

import {
  ConnectionError,
  type ConnectionFailureKind,
  createPlatformAdapter,
  type PlatformKind,
} from "@git-bulk-maestro/core"
import { useMutation } from "@tanstack/react-query"
import { useCallback, useState } from "react"
import { useConnection } from "../../../../features/connection"

/** ラジオで選ばせる2択。順序も画面に出す順。 */
export const PLATFORM_OPTIONS: readonly PlatformKind[] = ["github", "gitlab"]

export interface TestSuccess {
  username: string
  scopes: readonly string[] | undefined
  expiresAt: string | undefined
}

export interface TestFailure {
  message: string
  kind: ConnectionFailureKind
}

export type TestState =
  | { status: "idle" }
  | { status: "testing" }
  | { status: "success"; result: TestSuccess }
  | { status: "failure"; error: TestFailure }

function toTestFailure(error: unknown): TestFailure {
  if (error instanceof ConnectionError) {
    return { message: error.message, kind: error.kind }
  }
  return { message: String(error), kind: "unknown" }
}

export function useConnectionPage() {
  const { connection, saveConnection } = useConnection()

  // 保存済みの接続はマウント後に読み込まれるため、初期値には使えない。
  // 編集した値だけを持ち、未編集の間は保存済みの値を描画のたびに導出する。
  const [editedKind, setKindState] = useState<PlatformKind | undefined>()
  const [editedHost, setHostState] = useState<string | undefined>()
  const [editedToken, setTokenState] = useState<string | undefined>()
  const kind = editedKind ?? connection?.kind
  const host = editedHost ?? connection?.host ?? ""
  const token = editedToken ?? connection?.token ?? ""
  const {
    mutate,
    reset,
    status: testStatus,
    data: testResult,
    error: testError,
  } = useMutation({
    mutationFn: async (input: {
      kind: PlatformKind
      host: string
      token: string
    }): Promise<TestSuccess> => {
      const identity = await createPlatformAdapter({
        endpoint: { kind: input.kind, baseUrl: input.host },
        token: input.token,
      }).verifyConnection()
      return {
        username: identity.username,
        scopes: identity.scopes,
        expiresAt: identity.expiresAt,
      }
    },
  })
  const test: TestState =
    testStatus === "pending"
      ? { status: "testing" }
      : testStatus === "success"
        ? { status: "success", result: testResult }
        : testStatus === "error"
          ? { status: "failure", error: toTestFailure(testError) }
          : { status: "idle" }
  const [saved, setSaved] = useState(false)

  // 種別・ホスト・トークンのいずれかを変えたら、直前の接続テスト結果と保存完了表示は
  // その組み合わせに対するものではなくなるので消す。
  const setKind = useCallback(
    (next: PlatformKind) => {
      setKindState(next)
      reset()
      setSaved(false)
    },
    [reset],
  )

  const setHost = useCallback(
    (next: string) => {
      setHostState(next)
      reset()
      setSaved(false)
    },
    [reset],
  )

  const setToken = useCallback(
    (next: string) => {
      setTokenState(next)
      reset()
      setSaved(false)
    },
    [reset],
  )

  const trimmedHost = host.trim()
  const canSubmit =
    kind !== undefined && trimmedHost.length > 0 && token.length > 0

  const runTest = useCallback(() => {
    if (kind === undefined || trimmedHost.length === 0 || token.length === 0) {
      return
    }
    mutate({ kind, host: trimmedHost, token })
  }, [kind, trimmedHost, token, mutate])

  const save = useCallback(() => {
    if (kind === undefined || trimmedHost.length === 0 || token.length === 0) {
      return
    }
    saveConnection({ kind, host: trimmedHost, token })
    setSaved(true)
  }, [kind, trimmedHost, token, saveConnection])

  return {
    kind,
    setKind,
    host,
    setHost,
    token,
    setToken,
    canSubmit,
    test,
    runTest,
    saved,
    save,
  }
}
