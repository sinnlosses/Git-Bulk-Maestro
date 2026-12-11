import { describe, expect, it } from "vitest"
import {
  describeWriteArtifact,
  describeWriteChange,
  performWriteItem,
  WRITE_OPERATION_CONFIRMATIONS,
} from "./writeOperation"

describe("describeWriteArtifact", () => {
  it("変更リクエストは番号とリンクを履歴の名前とリンクにする", () => {
    expect(
      describeWriteArtifact({
        kind: "create-change-request",
        value: {
          number: 12,
          title: "Release",
          draft: false,
          webUrl: "https://example.com/pull/12",
        },
      }),
    ).toEqual({ name: "#12", url: "https://example.com/pull/12" })
  })
})

describe("performWriteItem", () => {
  it("変更リクエスト作成は、入力をそのままアダプタへ渡す", async () => {
    const received: unknown[] = []
    const artifact = await performWriteItem(
      {
        createTag: () => Promise.reject(new Error("unused")),
        createBranch: () => Promise.reject(new Error("unused")),
        setDefaultBranch: () => Promise.reject(new Error("unused")),
        createChangeRequest: async (_, request) => {
          received.push(request)
          return {
            number: 1,
            title: request.title,
            draft: true,
            webUrl: undefined,
          }
        },
      },
      { namespace: "acme", name: "widgets" },
      {
        kind: "create-change-request",
        source: "release/x",
        target: "main",
        title: "Release",
        description: "{date} のまま",
        draft: true,
      },
    )

    expect(received).toEqual([
      {
        source: "release/x",
        target: "main",
        title: "Release",
        description: "{date} のまま",
        draft: true,
      },
    ])
    expect(artifact.kind).toBe("create-change-request")
  })

  it("デフォルトブランチ変更は、固定した変更前の名前と、変更後の名前を結果にする", async () => {
    const artifact = await performWriteItem(
      {
        createTag: () => Promise.reject(new Error("unused")),
        createBranch: () => Promise.reject(new Error("unused")),
        createChangeRequest: () => Promise.reject(new Error("unused")),
        setDefaultBranch: async (_, name) => name,
      },
      { namespace: "acme", name: "widgets" },
      { kind: "change-default-branch", branch: "main", current: "master" },
    )

    expect(artifact).toEqual({
      kind: "change-default-branch",
      value: { previous: "master", current: "main" },
    })
    expect(describeWriteArtifact(artifact)).toEqual({
      name: "master → main",
      url: undefined,
    })
  })
})

describe("確認の定義", () => {
  it("デフォルトブランチ変更だけが確認の操作名を持ち、変更の内容を文にする", () => {
    expect(WRITE_OPERATION_CONFIRMATIONS["change-default-branch"]?.phrase).toBe(
      "change-default",
    )
    expect(WRITE_OPERATION_CONFIRMATIONS["create-tag"]).toBeUndefined()
    expect(
      describeWriteChange({
        kind: "change-default-branch",
        branch: "main",
        current: "master",
      }),
    ).toBe("master → main")
    expect(
      describeWriteChange({ kind: "create-tag", ref: "main", name: "v1" }),
    ).toBeUndefined()
  })
})
