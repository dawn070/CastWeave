import { FileCode, ImageDown, Loader2, Share } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { fileStamp, safeFilePart, saveBlob } from '@/lib/download'
import { svgToPngBlob } from '@/lib/image-export'
import type { ExportTheme } from '@/lib/svg-export'
import { useProjectStore } from '@/stores/project-store'
import { useThemeStore } from '@/stores/theme-store'

/**
 * 画布图片导出：SVG 直接生成文件，PNG 由同一份 SVG 经 canvas 光栅化。
 * 导出的是完整图谱（不受折叠影响），与画布共用标签避让与配色规则；
 * 配色可选浅色/深色，默认跟随当前界面。
 */
export function GraphExportActions({ disabled = false }: { disabled?: boolean }) {
  const resolved = useThemeStore((state) => state.resolved)
  const [open, setOpen] = useState(false)
  const [theme, setTheme] = useState<ExportTheme>(resolved)
  const [busy, setBusy] = useState<'svg' | 'png' | null>(null)

  /** 每次打开菜单都从当前界面配色开始，避免上次选择悄悄延续 */
  const handleOpenChange = (next: boolean) => {
    if (busy) return
    if (next) setTheme(resolved)
    setOpen(next)
  }

  const exportGraph = async (format: 'svg' | 'png') => {
    if (busy) return
    setBusy(format)
    try {
      const state = useProjectStore.getState()
      // 按需加载：SVG 生成器与内嵌 Inter 字体（base64）不进入首屏主包
      const [{ buildGraphSvg }, fontModule] = await Promise.all([
        import('@/lib/svg-export'),
        import('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?inline').catch(
          () => null,
        ),
      ])
      const result = buildGraphSvg(
        {
          project: state.project,
          groups: state.groups,
          persons: state.persons,
          relations: state.relations,
          layouts: state.layouts,
        },
        { theme, fontDataUrl: fontModule?.default },
      )
      const base = `castweave-${safeFilePart(state.project.name)}-${fileStamp()}-${theme}`
      const blob =
        format === 'svg'
          ? new Blob([result.svg], { type: 'image/svg+xml;charset=utf-8' })
          : await svgToPngBlob(result.svg, result.width, result.height)

      // 桌面端走系统「另存为」；用户取消时保持菜单打开，不提示成功
      if (!(await saveBlob(blob, `${base}.${format}`))) return

      toast.success(
        `已导出 ${format.toUpperCase()}（${theme === 'dark' ? '深色' : '浅色'}）：${result.width}×${result.height}${format === 'png' ? '（2 倍清晰度）' : ''}`,
      )
      setOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '导出失败')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="rounded-full"
          title="导出图片"
          aria-label="导出图片"
          disabled={disabled}
        >
          <Share aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-64">
        <p className="px-1 text-[11px] font-semibold tracking-[0.02em] text-muted-foreground">
          导出配色
        </p>
        <SegmentedControl
          ariaLabel="导出配色"
          size="sm"
          className="mt-1.5 flex w-full [&>button]:flex-1"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'light', label: '浅色' },
            { value: 'dark', label: '深色' },
          ]}
        />
        <div className="mt-3 grid gap-1.5">
          <ExportRow
            icon={<FileCode aria-hidden="true" />}
            label="SVG 矢量图"
            hint="可继续编辑"
            busy={busy === 'svg'}
            disabled={busy !== null}
            onClick={() => void exportGraph('svg')}
          />
          <ExportRow
            icon={<ImageDown aria-hidden="true" />}
            label="PNG 图片"
            hint="2 倍清晰度"
            busy={busy === 'png'}
            disabled={busy !== null}
            onClick={() => void exportGraph('png')}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}

function ExportRow({
  icon,
  label,
  hint,
  busy,
  disabled,
  onClick,
}: {
  icon: ReactNode
  label: string
  hint: string
  busy: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors duration-150 hover:bg-fill disabled:pointer-events-none disabled:opacity-50"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-fill text-foreground [&_svg]:size-4">
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-medium">{label}</span>
        <span className="block text-[11px] text-muted-foreground">{hint}</span>
      </span>
    </button>
  )
}
