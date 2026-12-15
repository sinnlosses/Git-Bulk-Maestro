import { Gitlab } from "@gitbeaker/rest"
import type { Connection } from "../platform/adapter"
import { gitlabRequesterFn } from "./requester"

// 戻り値の型は推論に任せる。`InstanceType<typeof Gitlab>` と書くと応答の欄の型が
// 緩み、呼び出し側が型を絞り直す必要が出る。
export function gitlabClient(connection: Connection) {
  return new Gitlab({
    host: connection.endpoint.baseUrl,
    token: connection.token,
    requesterFn: gitlabRequesterFn,
  })
}
