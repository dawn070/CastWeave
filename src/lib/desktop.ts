/**
 * 桌面端（Tauri）桥接。
 *
 * 只有 Tauri 环境才会加载这些模块；Web 构建走原来的浏览器下载 / 文件选择，
 * 行为与阶段 7 完全一致。文件读写由应用自己的 Rust 命令完成（见 src-tauri/src/lib.rs），
 * 没有开放 fs 插件的任意路径权限。
 */

type Unlisten = () => void

export function isDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/** 从绝对路径取文件名，用于提示与导入确认 */
export function fileNameFromPath(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

/** Blob → base64（分块避免超长参数导致栈溢出） */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary)
}

/** 原生「打开项目」对话框；取消时返回 null */
export async function pickProjectFile(): Promise<string | null> {
  const { open } = await import('@tauri-apps/plugin-dialog')
  const selected = await open({
    multiple: false,
    directory: false,
    title: '打开 CastWeave 项目',
    filters: [{ name: 'CastWeave 项目', extensions: ['castweave', 'json'] }],
  })
  return typeof selected === 'string' ? selected : null
}

/** 读取项目文本；大小与编码错误由 Rust 侧返回可读信息 */
export async function readProjectText(path: string): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<string>('read_project_text', { path })
}

function filtersFor(filename: string) {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.castweave') || lower.endsWith('.json')) {
    return [
      { name: 'CastWeave 项目', extensions: ['castweave'] },
      { name: 'JSON（Web 通用）', extensions: ['json'] },
    ]
  }
  if (lower.endsWith('.svg')) return [{ name: 'SVG 矢量图', extensions: ['svg'] }]
  if (lower.endsWith('.png')) return [{ name: 'PNG 图片', extensions: ['png'] }]
  return undefined
}

/** 原生「另存为」并写入文件；用户取消时返回 false */
export async function saveBlobNative(blob: Blob, filename: string): Promise<boolean> {
  const [{ save }, { invoke }] = await Promise.all([
    import('@tauri-apps/plugin-dialog'),
    import('@tauri-apps/api/core'),
  ])
  const path = await save({
    defaultPath: filename,
    title: '保存文件',
    filters: filtersFor(filename),
  })
  if (!path) return false

  const bytes = new Uint8Array(await blob.arrayBuffer())
  await invoke('write_file_base64', { path, dataBase64: bytesToBase64(bytes) })
  return true
}

/** 运行期间再次双击 .castweave 文件时收到路径 */
export async function onOpenProjectFile(handler: (path: string) => void): Promise<Unlisten> {
  const { listen } = await import('@tauri-apps/api/event')
  return listen<string>('open-project-file', (event) => handler(event.payload))
}

/** 启动时由文件关联传入的路径（取走即清空） */
export async function takePendingFile(): Promise<string | null> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<string | null>('take_pending_file')
}
