import { X } from 'lucide-react'

import { Section, Stat } from '@/components/common/section'
import { GroupDetails } from '@/components/group/group-details'
import { GroupForm } from '@/components/group/group-form'
import { PersonDetails } from '@/components/person/person-details'
import { PersonForm } from '@/components/person/person-form'
import { RelationDetails } from '@/components/relation/relation-details'
import { Button } from '@/components/ui/button'
import { partitionPersons } from '@/lib/person-query'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/**
 * 右侧浮动 inspector：始终悬浮在画布之上，带材质与阴影。
 * 内容与阶段 2–5 一致，仅换了呈现方式；画布适应视图会为它让出右侧空间。
 */
export function DetailsPanel() {
  const selection = useUiStore((state) => state.selection)
  const additionalSelection = useUiStore((state) => state.additionalSelection)
  const clearAdditionalSelection = useUiStore((state) => state.clearAdditionalSelection)
  const edit = useUiStore((state) => state.edit)
  const clearSelection = useUiStore((state) => state.clearSelection)
  const persons = useProjectStore((state) => state.persons)
  const groups = useProjectStore((state) => state.groups)
  const relations = useProjectStore((state) => state.relations)

  const person =
    selection?.type === 'person' ? persons.find((item) => item.id === selection.id) : undefined
  const group =
    selection?.type === 'group' ? groups.find((item) => item.id === selection.id) : undefined
  const relation =
    selection?.type === 'relation' ? relations.find((item) => item.id === selection.id) : undefined

  const title = edit
    ? edit.type === 'person'
      ? '编辑人物'
      : '编辑群体'
    : person
      ? '人物详情'
      : group
        ? '群体详情'
        : relation
          ? '关系详情'
          : '项目概览'

  return (
    <aside
      className="nm-material-strong absolute inset-y-3 right-3 z-20 flex w-80 flex-col overflow-hidden rounded-2xl border border-border/70 shadow-float"
      aria-label="详情面板"
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-4">
        <h2 className="text-[15px] leading-5 font-semibold tracking-[-0.01em]">{title}</h2>
        {(person || group || relation) && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="返回概览"
            title="返回概览"
            onClick={clearSelection}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {additionalSelection.length > 0 && (
          <div className="mb-4 flex items-start justify-between gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2">
            <p className="text-[11px] leading-4 text-muted-foreground">
              已选 {additionalSelection.length + 1} 项 · ctrl+点击可增减 · 拖动其中任一项可一起移动
            </p>
            <Button variant="ghost" size="sm" onClick={clearAdditionalSelection}>
              取消多选
            </Button>
          </div>
        )}
        {edit?.type === 'person' && person ? (
          <PersonForm person={person} />
        ) : edit?.type === 'group' && group ? (
          <GroupForm group={group} />
        ) : person ? (
          <PersonDetails person={person} />
        ) : group ? (
          <GroupDetails group={group} />
        ) : relation ? (
          <RelationDetails relation={relation} />
        ) : (
          <ProjectOverview />
        )}
      </div>
    </aside>
  )
}

function ProjectOverview() {
  const project = useProjectStore((state) => state.project)
  const persons = useProjectStore((state) => state.persons)
  const groups = useProjectStore((state) => state.groups)
  const relations = useProjectStore((state) => state.relations)
  const { ungrouped } = partitionPersons(persons)
  const updatedAt = dateTimeFormatter.format(new Date(project.updatedAt))

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border/60 bg-card/70 p-4 shadow-card">
        <p className="text-[11px] text-muted-foreground">当前项目</p>
        <p className="mt-1 text-[17px] leading-6 font-semibold tracking-[-0.01em]">
          《{project.name}》
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">更新于 {updatedAt}</p>
      </div>

      <dl className="grid grid-cols-2 gap-2.5">
        <Stat label="人物" value={persons.length} />
        <Stat label="群体" value={groups.length} />
        <Stat label="关系" value={relations.length} />
        <Stat label="未分组" value={ungrouped.length} />
      </dl>

      <Section title="使用说明">
        <ul className="space-y-1.5 text-[13px] leading-5 text-muted-foreground">
          <li>· 修改自动保存到本机浏览器，刷新或重开浏览器后恢复。</li>
          <li>· 顶栏「导出」下载 JSON 备份；「导入」先校验再替换，替换前自动备份。</li>
          <li>· 画布工具栏可导出图片，并可选择浅色或深色配色。</li>
          <li>· 图谱按「群体内 ELK 布局 + 群体间打包」生成；拖动过的位置会被保留。</li>
        </ul>
      </Section>

      <Section title="操作提示">
        <p className="text-[13px] leading-5 text-muted-foreground">
          拖动人物调整位置，滚轮缩放、拖动画布空白平移；悬停人物后从右侧圆点拖到另一人物即可建立关系，连线会自动接在最近的边上。单击人物、群体或关系线在右侧查看与编辑；按
          Delete 删除选中项，Ctrl+Z 撤回上一步。
        </p>
      </Section>

      <p className="rounded-xl border border-dashed border-border px-3 py-3 text-[11px] leading-4 text-muted-foreground">
        数据只保存在这台设备的浏览器里，不经过服务器。清除浏览器数据会一并清除项目，建议定期用顶栏「导出」保存
        JSON 备份。
      </p>
    </div>
  )
}
