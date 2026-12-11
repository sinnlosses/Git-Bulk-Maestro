/**
 * 文字列をブラウザの中だけでファイルとして保存する。サーバーを持たない静的エクスポートなので、
 * Blob の URL と `a[download]` で完結させる。
 */
export function downloadTextFile(
  filename: string,
  mimeType: string,
  content: string,
): void {
  const url = URL.createObjectURL(
    new Blob([content], { type: `${mimeType};charset=utf-8` }),
  )
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
