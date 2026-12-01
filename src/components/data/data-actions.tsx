import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { saveBackup } from '@/database/project-repository'
import { downloadBlob, fileStamp, safeFilePart } from '@/lib/download'
import { parseProjectFile, serializeProjectFile, type CastWeaveProject } from '@/lib/project-file'
import { replaceCurrentProject } from '@/services/project-library'
import { currentSnapshot } from '@/services/project-snapshot'
import { usePersistenceStore } from '@/stores/persistence-store'
import { useProjectStore } from '@/stores/project-store'

const MAX_IMPORT_BYTES = 20 * 1024 * 1024
const MAX_REPORTED_ERRORS = 8

interface PendingImport {
  fileName: string
  snapshot: CastWeaveProject
}

interface ImportFailure {
  fileName: string
  errors: string[]
}

/**
 * 项目级数据操作：JSON 导出、JSON 导入。
 *
 * 导入分两步：先完整校验（parseProjectFile），全部通过才弹出替换确认；
 * 校验失败只展示错误，不触碰正在使用的项目。替换前把当前数据写入备份表。
 */
export function DataActions() {
  const project = useProjectStore((state) => state.project)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<PendingImport | null>(null)
  const [failure, setFailure] = useState<ImportFailure | null>(null)
  const [importing, setImporting] = useState(false)

  const handleExport = () => {
    const text = serializeProjectFile(currentSnapshot())
    const name = `castweave-${safeFilePart(project.name)}-${fileStamp()}.json`
    downloadBlob(new Blob([text], { type: 'application/json;charset=utf-8' }), name)
    toast.success('已导出 JSON 备份')
  }

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // 清空 value，同一个文件可以再次选择（重复导入场景）
    event.target.value = ''
    if (!file) return

    if (file.size > MAX_IMPORT_BYTES) {
      setFailure({ fileName: file.name, errors: ['文件超过 20 MB，请检查是否选错文件'] })
      return
    }

    const result = parseProjectFile(await file.text())
    if (!result.ok) {
      setFailure({ fileName: file.name, errors: result.errors })
      return
    }
    setPending({ fileName: file.name, snapshot: result.value })
  }

  const handleConfirmImport = async () => {
    if (!pending || importing) return
    setImporting(true)
    try {
      // 备份是安全网：本地存储不可用时导入仍应可用，因此失败只提示、不阻断
      try {
        await saveBackup('import', currentSnapshot())
      } catch {
        toast.warning('无法写入自动备份，仍继续导入')
      }
      await replaceCurrentProject(pending.snapshot)
      const { snapshot } = pending
      toast.success(
        `已导入「${snapshot.project.name}」：${snapshot.persons.length} 人物 · ${snapshot.groups.length} 群体 · ${snapshot.relations.length} 关系`,
      )
      const status = usePersistenceStore.getState().status
      if (status === 'error' || status === 'load-error') {
        toast.warning('本地保存当前不可用，请用「导出」立即备份这份导入的数据。', {
          duration: 8000,
        })
      }
      setPending(null)
    } catch (error) {
      toast.error(`导入失败：${error instanceof Error ? error.message : '未知错误'}`)
    } finally {
      setImporting(false)
    }
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="选择要导入的 JSON 文件"
        onChange={(event) => void handleFileChange(event)}
      />
      <Button variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>
        <Upload aria-hidden="true" />
        <span className="hidden lg:inline">导入</span>
      </Button>
      <Button variant="ghost" size="sm" onClick={handleExport}>
        <Download aria-hidden="true" />
        <span className="hidden lg:inline">导出</span>
      </Button>

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !importing) setPending(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>导入并替换当前项目？</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>
                  文件：{pending?.fileName}
                  <br />
                  项目：《{pending?.snapshot.project.name}》 · {pending?.snapshot.persons.length}{' '}
                  人物 · {pending?.snapshot.groups.length} 群体 ·{' '}
                  {pending?.snapshot.relations.length} 关系 · {pending?.snapshot.layouts.length}{' '}
                  条坐标
                </p>
                <p className="mt-2">
                  当前项目《{project.name}》的数据将被替换，替换前会自动备份。此操作不可撤销。
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction disabled={importing} onClick={() => void handleConfirmImport()}>
              {importing ? '正在导入…' : '导入并替换'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={failure !== null} onOpenChange={(open) => !open && setFailure(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>无法导入这个文件</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>{failure?.fileName} 未通过校验，当前项目没有任何改动。</p>
                <ul className="mt-2 max-h-52 list-disc space-y-1 overflow-y-auto pl-4 text-left">
                  {failure?.errors.slice(0, MAX_REPORTED_ERRORS).map((error, index) => (
                    <li key={index}>{error}</li>
                  ))}
                </ul>
                {failure && failure.errors.length > MAX_REPORTED_ERRORS && (
                  <p className="mt-2">还有更多问题未显示。</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>关闭</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
