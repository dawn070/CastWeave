/**
 * 当前打开的项目 ID（界面偏好，不写入项目数据）。
 *
 * 多项目后 IndexedDB 里可以有多行项目；启动时据此决定恢复哪一个，
 * 而不是简单地取「最近保存」的那一行。
 */

const ACTIVE_KEY = 'novelmap:active-project'

export function readActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY) || null
  } catch {
    return null
  }
}

export function writeActiveProjectId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id)
    else localStorage.removeItem(ACTIVE_KEY)
  } catch {
    // localStorage 不可用时退回「最近保存的项目」
  }
}
