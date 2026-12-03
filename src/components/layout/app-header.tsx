import { BrandMark } from '@/components/layout/brand-mark'
import { ThemeSwitcher } from '@/components/layout/theme-switcher'
import { DataActions } from '@/components/data/data-actions'
import { SaveStatus } from '@/components/data/save-status'
import { Badge } from '@/components/ui/badge'
import { isSampleProject } from '@/data/mock-data'
import { useProjectStore } from '@/stores/project-store'

export function AppHeader() {
  const project = useProjectStore((state) => state.project)

  return (
    <header className="nm-material relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border/70 px-4">
      <BrandMark className="size-7 shrink-0 rounded-[8px] shadow-sm" />
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="text-[15px] leading-none font-semibold tracking-[-0.015em]">
          CastWeave
        </span>
        <span className="hidden text-[11px] text-muted-foreground sm:inline">人物关系图</span>
      </div>
      <div className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden="true" />
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="hidden text-[11px] text-muted-foreground md:inline">当前项目</span>
        <p className="truncate text-[13px] font-medium">《{project.name}》</p>
        {isSampleProject(project) && (
          <Badge
            variant="outline"
            className="shrink-0"
            title="内置示例项目：人物与关系均为演示数据，可自由编辑；也可以从项目菜单新建自己的项目。"
          >
            示例
          </Badge>
        )}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <SaveStatus />
        <div className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
        <ThemeSwitcher />
        <div className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
        <DataActions />
      </div>
    </header>
  )
}
