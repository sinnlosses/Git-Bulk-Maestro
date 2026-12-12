import { GitbeakerRequestError } from "@gitbeaker/rest"
import type { Connection } from "../platform/adapter"

export function gitlabConnection(): Connection {
  return {
    endpoint: { kind: "gitlab", baseUrl: "https://gitlab.example.com" },
    token: "gl-token",
  }
}

export function gitlabRequestError(
  status: number,
  message: string,
): GitbeakerRequestError {
  return new GitbeakerRequestError(message, {
    cause: { description: message, request: {}, response: { status } },
  } as ConstructorParameters<typeof GitbeakerRequestError>[1])
}
