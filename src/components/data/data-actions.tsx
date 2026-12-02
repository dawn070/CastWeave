import { Download, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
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
import {
  fileNameFromPath,
  isDesktop,
  onOpenProjectFile,
  pickProjectFile,
  readProjectText,
  takePendingFile,
} from '@/lib/desktop'
import { fileStamp, safeFilePart, saveBlob } from '@/lib/download'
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

  const handleExport = async () => {
    const text = serializeProjectFile(currentSnapshot())
    // 桌面端用关联扩展名 .castweave，双击即可用 CastWeave 打开；Web 端保持 .json
    const extension = isDesktop() ? 'castweave' : 'json'
    const name = `castweave-${safeFilePart(project.name)}-${fileStamp()}.${extension}`
    try {
      const saved = await saveBlob(
        new Blob([text], { type: 'application/json;charset=utf-8' }),
        name,
      )
      if (saved) {
        toast.success(extension === 'castweave' ? '已导出项目文件' : '已导出 JSON 备份')
      }
    } catch (error) {
      toast.error(`导出失败：${error instanceof Error ? error.message : '未知错误'}`)
    }
  }

  /** 校验并放入待确认状态；校验失败只展示问题，不触碰当前项目 */
  const stageImport = useCallback((fileName: string, text: string) => {
    const result = parseProjectFile(text)
    if (!result.ok) {
      setFailure({ fileName, errors: result.errors })
      return
    }
    setPending({ fileName, snapshot: result.value })
  }, [])

  /** 读取一个路径（来自原生对话框或文件关联）并进入导入确认 */
  const openPath = useCallback(
    async (path: string) => {
      const fileName = fileNameFromPath(path)
      try {
        stageImport(fileName, await readProjectText(path))
      } catch (error) {
        setFailure({
          fileName,
          errors: [error instanceof Error ? error.message : '无法读取文件'],
        })
      }
    },
    [stageImport],
  )

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // 清空 value，同一个文件可以再次选择（重复导入场景）
    event.target.value = ''
    if (!file) return

    if (file.size > MAX_IMPORT_BYTES) {
      setFailure({ fileName: file.name, errors: ['文件超过 20 MB，请检查是否选错文件'] })
      return
    }
    stageImport(file.name, await file.text())
  }

  const handleImportClick = () => {
    if (!isDesktop()) {
      fileInputRef.current?.click()
      return
    }
    void pickProjectFile().then((path) => {
      if (path) void openPath(path)
    })
  }

  // 桌面端：启动时的文件关联路径 + 运行期间第二次双击文件
  useEffect(() => {
    if (!isDesktop()) return
    let disposed = false
    let unlisten: (() => void) | undefined

    void (async () => {
      const remove = await onOpenProjectFile((path) => void openPath(path))
      if (disposed) remove()
      else unlisten = remove

      const pendingPath = await takePendingFile()
      if (pendingPath && !disposed) void openPath(pendingPath)
    })()

    return () => {
      disposed = true
      unlisten?.()
    }
  }, [openPath])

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
        accept="application/json,.json,.castweave"
        className="hidden"
        aria-label="选择要导入的 JSON 文件"
        onChange={(event) => void handleFileChange(event)}
      />
      <Button variant="ghost" size="sm" onClick={handleImportClick}>
        <Upload aria-hidden="true" />
        <span className="hidden lg:inline">导入</span>
      </Button>
      <Button variant="ghost" size="sm" onClick={() => void handleExport()}>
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
