import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { type FakePlatform, startFakePlatform } from "./server"

let platform: FakePlatform

beforeAll(async () => {
  platform = await startFakePlatform()
})

afterAll(async () => {
  await platform.close()
})

beforeEach(async () => {
  await fetch(`${platform.url}/_control/reset`, { method: "POST" })
})

const ORIGIN = "http://localhost:3000"

async function repositoryNames(namespace: string): Promise<string[]> {
  const response = await fetch(
    `${platform.url}/_control/repositories?namespace=${namespace}`,
  )
  const body: unknown = await response.json()
  if (!Array.isArray(body)) throw new Error(`一覧ではない応答: ${body}`)
  return body.map((repository) => repository.name)
}

function addRepository(namespace: string, repository: unknown) {
  return fetch(`${platform.url}/_control/repositories`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ namespace, repository }),
  })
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
  it("GitHub 互換の面は、誤ったトークンにも無いトークンにも 401 を返す", async () => {
    const wrong = await fetch(`${platform.baseUrlOf("github")}/user`, {
      headers: { Authorization: "token wrong-token" },
    })
    const missing = await fetch(`${platform.baseUrlOf("github")}/user`)

    expect(wrong.status).toBe(401)
    expect(await wrong.json()).toMatchObject({ message: "Bad credentials" })
    expect(missing.status).toBe(401)
  })

  it("GitLab 互換の面は、誤ったトークンにも無いトークンにも 401 を返す", async () => {
    const wrong = await fetch(`${platform.baseUrlOf("gitlab")}/api/v4/user`, {
      headers: { "PRIVATE-TOKEN": "wrong-token" },
    })
    const missing = await fetch(`${platform.baseUrlOf("gitlab")}/api/v4/user`)

    expect(wrong.status).toBe(401)
    expect(await wrong.json()).toEqual({ message: "401 Unauthorized" })
    expect(missing.status).toBe(401)
  })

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
    const allowed = (response.headers.get("access-control-allow-headers") ?? "")
      .toLowerCase()
      .split(/,\s*/)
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
    const exposed = (
      response.headers.get("access-control-expose-headers") ?? ""
    )
      .toLowerCase()
      .split(/,\s*/)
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

function setRateLimited(body: unknown) {
  return fetch(`${platform.url}/_control/rate-limit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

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
    expect((await setRateLimited({ limited: true })).status).toBe(204)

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
    await setRateLimited({ limited: true })

    const response = await fetch(`${platform.baseUrlOf("github")}/user`, {
      headers: { Authorization: "token wrong-token" },
    })

    expect(response.status).toBe(401)
  })

  it("limited: false とリセットで戻る", async () => {
    await setRateLimited({ limited: true })
    await setRateLimited({ limited: false })
    expect((await github()).status).toBe(200)

    await setRateLimited({ limited: true })
    await fetch(`${platform.url}/_control/reset`, { method: "POST" })
    expect((await gitlab()).status).toBe(200)
  })

  it("レートリミットのヘッダを CORS で公開する", async () => {
    await setRateLimited({ limited: true })

    const exposed = (
      (await github()).headers.get("access-control-expose-headers") ?? ""
    )
      .toLowerCase()
      .split(/,\s*/)

    expect(exposed).toEqual(
      expect.arrayContaining([
        "x-ratelimit-remaining",
        "x-ratelimit-reset",
        "retry-after",
      ]),
    )
  })

  it("本文が { limited: boolean } でなければ 400", async () => {
    expect((await setRateLimited({ limited: "yes" })).status).toBe(400)
  })
})

describe("制御用の口", () => {
  it("種データの Namespace とリポジトリを一覧できる", async () => {
    expect(await repositoryNames("acme-platform")).toHaveLength(12)
    expect(await repositoryNames("acme-labs")).toHaveLength(3)
    expect(await repositoryNames("demo-user")).not.toHaveLength(0)
  })

  it("足したリポジトリが一覧に出る", async () => {
    const response = await addRepository("acme-labs", {
      name: "new-service",
      defaultBranch: "main",
      history: ["Initial commit"],
    })

    expect(response.status).toBe(201)
    expect(await repositoryNames("acme-labs")).toContain("new-service")
  })

  it("リセットで、足したリポジトリが消えて初期状態に戻る", async () => {
    const before = await repositoryNames("acme-platform")
    await addRepository("acme-platform", {
      name: "temporary",
      defaultBranch: "main",
      history: ["Initial commit"],
    })

    const reset = await fetch(`${platform.url}/_control/reset`, {
      method: "POST",
    })

    expect(reset.status).toBe(204)
    expect(await repositoryNames("acme-platform")).toEqual(before)
  })

  it("同名のリポジトリ・無い Namespace・履歴を外れた種データを拒む", async () => {
    const duplicate = await addRepository("acme-platform", {
      name: "billing-api",
      defaultBranch: "main",
      history: ["Initial commit"],
    })
    const missingNamespace = await addRepository("no-such-group", {
      name: "x",
      defaultBranch: "main",
      history: ["Initial commit"],
    })
    const outOfHistory = await addRepository("acme-labs", {
      name: "broken",
      defaultBranch: "main",
      history: ["Initial commit"],
      tags: { "v1.0.0": 2 },
    })
    const bogusCiStatus = await addRepository("acme-labs", {
      name: "bogus-ci",
      defaultBranch: "main",
      history: ["Initial commit"],
      ciRuns: { main: ["bogus"] },
    })

    expect(duplicate.status).toBe(409)
    expect(missingNamespace.status).toBe(404)
    expect(outOfHistory.status).toBe(422)
    expect(bogusCiStatus.status).toBe(400)
    expect(await repositoryNames("acme-labs")).not.toContain("broken")
    expect(await repositoryNames("acme-labs")).not.toContain("bogus-ci")
  })
})
