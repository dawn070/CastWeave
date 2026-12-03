import { Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { isSampleProject } from '@/data/mock-data'
import {
  createProject,
  deleteProject,
  listProjectSummaries,
  renameProject,
  switchProject,
  type ProjectSummary,
} from '@/services/project-library'
import { cn } from '@/lib/utils'
import { useProjectStore } from '@/stores/project-store'

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit' })

type FormMode = 'idle' | 'create' | 'rename'

/**
 * 左栏项目切换器：列出本机保存的全部小说项目，支持新建、切换、重命名、删除。
 * 数据操作全部在 project-library 里完成，这里只负责界面与提示。
 */
export function ProjectSwitcher() {
  const project = useProjectStore((state) => state.project)
  const persons = useProjectStore((state) => state.persons)
  const groups = useProjectStore((state) => state.groups)
  const relations = useProjectStore((state) => state.relations)

  const [open, setOpen] = useState(false)
  const [summaries, setSummaries] = useState<ProjectSummary[]>([])
  const [mode, setMode] = useState<FormMode>('idle')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const refresh = async () => {
    try {
      setSummaries(await listProjectSummaries())
    } catch {
      // 读取列表失败不影响当前项目；打开菜单时再重试
      setSummaries([])
    }
  }

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setMode('idle')
      setName('')
      setError(null)
      void refresh()
    }
  }

  const startForm = (next: FormMode) => {
    setMode(next)
    setName(next === 'rename' ? project.name : '')
    setError(null)
  }

  const submitForm = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (mode === 'create') {
        const result = await createProject(name)
        if (!result.ok) {
          setError(result.error)
          return
        }
        toast.success(`已创建《${result.value.name}》`)
        setOpen(false)
        return
      }
      const result = await renameProject(name)
      if (!result.ok) {
        setError(result.error)
        return
      }
      toast.success('已重命名项目')
      setMode('idle')
      setName('')
      setError(null)
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  const handleSwitch = async (id: string) => {
    const result = await switchProject(id)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setOpen(false)
  }

  const handleDelete = async () => {
    const result = await deleteProject(project.id)
    setConfirmDelete(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('已删除项目')
    setOpen(false)
  }

  return (
    <>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="项目菜单"
            className="group flex min-w-0 flex-1 items-center gap-1 text-left"
          >
            <span className="min-w-0">
              <span className="block text-[11px] text-muted-foreground">当前项目</span>
              <span className="flex items-center gap-1">
                <span className="truncate text-[15px] leading-5 font-semibold">
                  《{project.name}》
                </span>
                <ChevronDown
                  className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-180"
                  aria-hidden="true"
                />
              </span>
            </span>
          </button>
        </PopoverTrigger>

        <PopoverContent align="start" className="w-80 p-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-[12px] font-semibold">小说项目</p>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="新建项目"
              title="新建项目"
              onClick={() => startForm('create')}
            >
              <Plus aria-hidden="true" />
            </Button>
          </div>

          {mode !== 'idle' && (
            <form
              className="mt-2 space-y-1.5 px-1"
              onSubmit={(event) => {
                event.preventDefault()
                void submitForm()
              }}
            >
              <Input
                autoFocus
                value={name}
                aria-label="项目名称"
                placeholder="小说名称，回车确认"
                aria-invalid={Boolean(error) || undefined}
                onChange={(event) => {
                  setName(event.target.value)
                  if (error) setError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    setMode('idle')
                    setError(null)
                  }
                }}
                className="h-8 text-[13px]"
              />
              <div className="flex items-center gap-1.5">
                <Button type="submit" size="sm" disabled={busy}>
                  {mode === 'create' ? '创建' : '保存'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMode('idle')
                    setError(null)
                  }}
                >
                  取消
                </Button>
              </div>
              {error && (
                <p className="text-[11px] text-destructive" role="alert">
                  {error}
                </p>
              )}
            </form>
          )}

          <ul className="mt-2 max-h-64 space-y-0.5 overflow-y-auto" aria-label="项目列表">
            {summaries.length === 0 ? (
              <li className="px-2 py-2 text-[11px] text-muted-foreground">正在读取项目…</li>
            ) : (
              summaries.map((item) => {
                const current = item.id === project.id
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => void handleSwitch(item.id)}
                      aria-current={current ? 'true' : undefined}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-[9px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-fill',
                        current && 'bg-primary/12',
                      )}
                    >
                      <span className="flex size-5 shrink-0 items-center justify-center">
                        {current && <Check className="size-3.5 text-primary" aria-hidden="true" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1">
                          <span
                            className={cn(
                              'block truncate text-[13px]',
                              current && 'font-medium text-primary',
                            )}
                          >
                            {item.name}
                          </span>
                          {isSampleProject(item) && (
                            <Badge
                              variant="outline"
                              className="shrink-0 px-1 py-0 text-[9px] leading-3"
                            >
                              示例
                            </Badge>
                          )}
                        </span>
                        <span className="block truncate text-[10.5px] text-muted-foreground">
                          {item.persons} 人物 · {item.relations} 关系 ·{' '}
                          {dateFormatter.format(new Date(item.updatedAt))}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })
            )}
          </ul>

          <div className="mt-2 flex items-center gap-1 border-t border-border/70 pt-2">
            <Button
              variant="ghost"
              size="sm"
              aria-label="重命名当前项目"
              onClick={() => startForm('rename')}
            >
              <Pencil aria-hidden="true" />
              重命名
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              aria-label="删除当前项目"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 aria-hidden="true" />
              删除
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`删除《${project.name}》？`}
        description={`将删除该项目的 ${persons.length} 个人物、${groups.length} 个群体、${relations.length} 条关系与全部节点位置。删除后不可恢复；如需保留，请先导出 JSON 备份。`}
        confirmLabel="删除项目"
        destructive
        onConfirm={() => void handleDelete()}
      />
    </>
  )
}
