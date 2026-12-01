/**
 * 下载工具：JSON / SVG / PNG 共用一个入口。
 * 用 <a download> 触发浏览器下载，不依赖任何第三方库。
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  // 立刻 revoke 会让部分浏览器来不及开始下载，延后释放
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 文件名里的项目名可能含路径字符，统一替换成短横线 */
export function safeFilePart(value: string): string {
  return value.trim().replace(/[\\/:*?"<>|\s]+/g, '-') || 'castweave'
}

/** 本地时间戳：20261129-1542 */
export function fileStamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
}
