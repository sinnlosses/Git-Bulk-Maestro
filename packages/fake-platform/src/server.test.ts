import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { type ControlClient, controlClient } from "./controlClient"
import { type FakePlatform, startFakePlatform } from "./server"

let platform: FakePlatform
let control: ControlClient

beforeAll(async () => {
  platform = await startFakePlatform()
  control = controlClient(platform.url)
})

afterAll(async () => {
  await platform.close()
})

beforeEach(async () => {
  await control.reset()
})

const ORIGIN = "http://localhost:3000"

async function repositoryNames(namespace: string): Promise<string[]> {
  return (await control.listRepositories(namespace)).map(({ name }) => name)
}

/** ヘッダの値をカンマで分け、小文字にして返す。 */
function headerList(response: Response, name: string): string[] {
  return (response.headers.get(name) ?? "").toLowerCase().split(/,\s*/)
}

describe("startFakePlatform", () => {
  it("呼ぶたびに別の空きポートで起動する", async () => {
    const another = await startFakePlatform()
    try {
      expect(another.url).not.toBe(platform.url)
      expect(another.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
    } finally {
      await another.close()
    }
  })

  it("面の接続先は同じポートの接頭辞で分かれる", () => {
    expect(platform.baseUrlOf("github")).toBe(`${platform.url}/github`)
    expect(platform.baseUrlOf("gitlab")).toBe(`${platform.url}/gitlab`)
  })
})

describe("アクセストークンの検査", () => {
  it.each([
    {
      kind: "github" as const,
      path: "/user",
      wrongHeaders: { Authorization: "token wrong-token" },
      body: expect.objectContaining({ message: "Bad credentials" }),
    },
    {
      kind: "gitlab" as const,
      path: "/api/v4/user",
      wrongHeaders: { "PRIVATE-TOKEN": "wrong-token" },
      body: { message: "401 Unauthorized" },
    },
  ])(
    "$kind 互換の面は、誤ったトークンにも無いトークンにも 401 を返す",
    async ({ kind, path, wrongHeaders, body }) => {
      const url = `${platform.baseUrlOf(kind)}${path}`
      const wrong = await fetch(url, { headers: wrongHeaders })
      const missing = await fetch(url)

      expect(wrong.status).toBe(401)
      expect(await wrong.json()).toEqual(body)
      expect(missing.status).toBe(401)
    },
  )

  it("固定のトークンは両方の面で通り、無い経路は 404 になる", async () => {
    const github = await fetch(`${platform.baseUrlOf("github")}/no-such-path`, {
      headers: { Authorization: `token ${platform.token}` },
    })
    const gitlab = await fetch(
      `${platform.baseUrlOf("gitlab")}/api/v4/no-such-path`,
      { headers: { "PRIVATE-TOKEN": platform.token } },
    )

    expect(github.status).toBe(404)
    expect(gitlab.status).toBe(404)
  })
})

describe("CORS", () => {
  it("プリフライトに、オリジン・メソッド・認証のヘッダを許す応答を返す", async () => {
    const response = await fetch(
      `${platform.baseUrlOf("gitlab")}/api/v4/user`,
      {
        method: "OPTIONS",
        headers: {
          Origin: ORIGIN,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "private-token, content-type",
        },
      },
    )

    expect(response.status).toBe(204)
    expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN)
    expect(response.headers.get("access-control-allow-methods")).toContain(
      "POST",
    )
    const allowed = headerList(response, "access-control-allow-headers")
    expect(allowed).toEqual(
      expect.arrayContaining([
        "authorization",
        "private-token",
        "content-type",
      ]),
    )
  })

  it("Origin を付けたリクエストには、失敗の応答にもオリジンとページング用のヘッダの公開を返す", async () => {
    const response = await fetch(`${platform.baseUrlOf("github")}/user`, {
      headers: { Origin: ORIGIN, Authorization: "token wrong-token" },
    })

    expect(response.status).toBe(401)
    expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN)
    const exposed = headerList(response, "access-control-expose-headers")
    expect(exposed).toEqual(
      expect.arrayContaining([
        "link",
        "x-total",
        "x-total-pages",
        "x-next-page",
        "x-oauth-scopes",
      ]),
    )
  })

  it("Origin が無いリクエストには CORS のヘッダを付けない", async () => {
    const response = await fetch(`${platform.baseUrlOf("github")}/user`)

    expect(response.headers.get("access-control-allow-origin")).toBeNull()
  })
})

describe("レートリミットの切り替え", () => {
  const github = () =>
    fetch(`${platform.baseUrlOf("github")}/user`, {
      headers: { Authorization: `token ${platform.token}`, Origin: ORIGIN },
    })
  const gitlab = () =>
    fetch(`${platform.baseUrlOf("gitlab")}/api/v4/user`, {
      headers: { "PRIVATE-TOKEN": platform.token, Origin: ORIGIN },
    })

  it("切り替えると両方の面が、面ごとの形のレートリミットの応答を返す", async () => {
    expect((await control.setRateLimited(true)).status).toBe(204)

    const githubResponse = await github()
    expect(githubResponse.status).toBe(403)
    expect(githubResponse.headers.get("x-ratelimit-remaining")).toBe("0")
    expect(githubResponse.headers.get("x-ratelimit-reset")).toMatch(/^\d+$/)
    expect(await githubResponse.json()).toMatchObject({
      message: expect.not.stringMatching(/rate limit/i),
      documentation_url: expect.any(String),
    })

    const gitlabResponse = await gitlab()
    expect(gitlabResponse.status).toBe(429)
    expect(gitlabResponse.headers.get("retry-after")).toMatch(/^\d+$/)
    expect(await gitlabResponse.json()).toEqual({ message: "Retry later" })
  })

  it("トークンを確かめる前のリクエストには、これまでどおり 401 を返す", async () => {
    await control.setRateLimited(true)

    const response = await fetch(`${platform.baseUrlOf("github")}/user`, {
      headers: { Authorization: "token wrong-token" },
    })

    expect(response.status).toBe(401)
  })

  it("limited: false とリセットで戻る", async () => {
    await control.setRateLimited(true)
    await control.setRateLimited(false)
    expect((await github()).status).toBe(200)

    await control.setRateLimited(true)
    await control.reset()
    expect((await gitlab()).status).toBe(200)
  })

  it("レートリミットのヘッダを CORS で公開する", async () => {
    await control.setRateLimited(true)

    const exposed = headerList(await github(), "access-control-expose-headers")

    expect(exposed).toEqual(
      expect.arrayContaining([
        "x-ratelimit-remaining",
        "x-ratelimit-reset",
        "retry-after",
      ]),
    )
  })

  it("本文が { limited: boolean } でなければ 400", async () => {
    const response = await fetch(`${platform.url}/_control/rate-limit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limited: "yes" }),
    })

    expect(response.status).toBe(400)
  })
})

describe("制御用の口", () => {
  it("種データの Namespace とリポジトリを一覧できる", async () => {
    expect(await repositoryNames("acme-platform")).toHaveLength(12)
    expect(await repositoryNames("acme-labs")).toHaveLength(3)
    expect(await repositoryNames("demo-user")).not.toHaveLength(0)
  })

  it("足したリポジトリが一覧に出る", async () => {
    const response = await control.addRepository("acme-labs", {
      name: "new-service",
      defaultBranch: "main",
      history: ["Initial commit"],
    })

    expect(response.status).toBe(201)
    expect(await repositoryNames("acme-labs")).toContain("new-service")
  })

  it("リセットで、足したリポジトリが消えて初期状態に戻る", async () => {
    const before = await repositoryNames("acme-platform")
    await control.addRepository("acme-platform", {
      name: "temporary",
      defaultBranch: "main",
      history: ["Initial commit"],
    })

    const reset = await control.reset()

    expect(reset.status).toBe(204)
    expect(await repositoryNames("acme-platform")).toEqual(before)
  })

  it("同名のリポジトリ・無い Namespace・履歴を外れた種データを拒む", async () => {
    const duplicate = await control.addRepository("acme-platform", {
      name: "billing-api",
      defaultBranch: "main",
      history: ["Initial commit"],
    })
    const missingNamespace = await control.addRepository("no-such-group", {
      name: "x",
      defaultBranch: "main",
      history: ["Initial commit"],
    })
    const outOfHistory = await control.addRepository("acme-labs", {
      name: "broken",
      defaultBranch: "main",
      history: ["Initial commit"],
      tags: { "v1.0.0": 2 },
    })
    const bogusCiStatus = await fetch(`${platform.url}/_control/repositories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        namespace: "acme-labs",
        repository: {
          name: "bogus-ci",
          defaultBranch: "main",
          history: ["Initial commit"],
          ciRuns: { main: ["bogus"] },
        },
      }),
    })

    expect(duplicate.status).toBe(409)
    expect(missingNamespace.status).toBe(404)
    expect(outOfHistory.status).toBe(422)
    expect(bogusCiStatus.status).toBe(400)
    expect(await repositoryNames("acme-labs")).not.toContain("broken")
    expect(await repositoryNames("acme-labs")).not.toContain("bogus-ci")
  })
})
