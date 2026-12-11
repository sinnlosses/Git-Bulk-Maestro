import { describe, expect, it } from "vitest"
import { describeWriteArtifact, performWriteItem } from "./writeOperation"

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
})
