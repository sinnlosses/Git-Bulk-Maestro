import { Octokit } from "@octokit/rest"
import type { Connection } from "../platform/adapter"

const silent = (): void => {}

// SDK は失敗したリクエストを console.error へ出力する。想定内の 404(無いブランチなど)も
// 出力され、利用者が失敗と読み違えるので止める。失敗の理由は ConnectionError で届ける。
export function githubClient(connection: Connection): Octokit {
  return new Octokit({
    auth: connection.token,
    baseUrl: connection.endpoint.baseUrl,
    log: { debug: silent, info: silent, warn: silent, error: silent },
  })
}
