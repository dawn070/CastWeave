import { AlertTriangle, CloudCheck, Loader2 } from 'lucide-react'

import { usePersistenceStore } from '@/stores/persistence-store'

/** 顶栏的本地保存状态：读取中 / 保存中 / 已保存 15:42 / 保存失败 */
export function SaveStatus() {
  const status = usePersistenceStore((state) => state.status)
  const lastSavedAt = usePersistenceStore((state) => state.lastSavedAt)

  if (status === 'loading') {
    return (
      <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        读取本地数据…
      </span>
    )
  }

  if (status === 'saving') {
    return (
      <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        保存中…
      </span>
    )
  }

  if (status === 'error' || status === 'load-error') {
    return (
      <span className="hidden items-center gap-1 text-xs text-destructive sm:inline-flex">
        <AlertTriangle className="size-3.5" aria-hidden="true" />
        {status === 'load-error' ? '读取失败' : '保存失败'}
      </span>
    )
  }

  return (
    <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
      <CloudCheck className="size-3.5 text-success" aria-hidden="true" />
      已保存{lastSavedAt ? ` ${formatTime(lastSavedAt)}` : ''}
    </span>
  )
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}
