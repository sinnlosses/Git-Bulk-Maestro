import type {
  BulkReport,
  Namespace,
  RepositoryRef,
  RepositorySummary,
} from "@git-bulk-maestro/core"
import { beforeEach, type MockInstance, vi } from "vitest"

export function namespace(): Namespace {
  return { kind: "organization", path: "acme", label: "Acme" }
}

export function repo(name: string): RepositoryRef {
  return { namespace: "acme", name }
}

export function repositoriesReport(
  names: readonly string[],
  defaultBranchOf: (name: string) => string = () => "main",
): BulkReport<RepositorySummary> {
  const outcomes = names.map((name) => ({
    status: "fulfilled" as const,
    repository: repo(name),
    value: {
      repository: repo(name),
      defaultBranch: defaultBranchOf(name),
      webUrl: undefined,
      openChangeRequestCount: 0,
    },
  }))
  return { outcomes, succeeded: outcomes.length, failed: 0 }
}

export interface CapturedConsole {
  readonly log: MockInstance
  readonly error: MockInstance
  loggedText(): string
  lastLoggedJson<T = unknown>(): T
}

/** `console.log`・`console.error` を各テストの前に差し替える。復元は `restoreMocks` が行う。 */
export function captureConsole(): CapturedConsole {
  let log: MockInstance
  let error: MockInstance
  beforeEach(() => {
    log = vi.spyOn(console, "log").mockImplementation(() => undefined)
    error = vi.spyOn(console, "error").mockImplementation(() => undefined)
  })
  return {
    get log() {
      return log
    },
    get error() {
      return error
    },
    loggedText: () =>
      log.mock.calls.map((args: unknown[]) => args.join(" ")).join("\n"),
    lastLoggedJson: <T = unknown>(): T => {
      const output = log.mock.calls.at(-1)?.[0]
      if (typeof output !== "string") {
        throw new Error("console.log に文字列以外が渡されました")
      }
      return JSON.parse(output) as T
    },
  }
}
