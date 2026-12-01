import { Boxes, PanelLeftClose, PanelLeftOpen, Plus, Search, Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'

import { ProjectSwitcher } from '@/components/layout/project-switcher'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { resolveGroupColor, UNGROUPED_COLOR, withAlpha } from '@/lib/group-palette'
import { filterPersons, partitionPersons } from '@/lib/person-query'
import { cn } from '@/lib/utils'
import { useProjectStore } from '@/stores/project-store'
import type { CreateResult } from '@/stores/project-store'
import { useThemeStore } from '@/stores/theme-store'
import { useUiStore } from '@/stores/ui-store'
import type { Gender, Group, Person } from '@/types/models'

export function LeftSidebar() {
  const project = useProjectStore((state) => state.project)
  const groups = useProjectStore((state) => state.groups)
  const persons = useProjectStore((state) => state.persons)
  const createGroup = useProjectStore((state) => state.createGroup)
  const createPerson = useProjectStore((state) => state.createPerson)

  const searchQuery = useUiStore((state) => state.searchQuery)
  const selection = useUiStore((state) => state.selection)
  const collapsed = useUiStore((state) => state.sidebarCollapsed)
  const setSidebarCollapsed = useUiStore((state) => state.setSidebarCollapsed)
  const setSearchQuery = useUiStore((state) => state.setSearchQuery)
  const selectGroup = useUiStore((state) => state.selectGroup)
  const locatePerson = useUiStore((state) => state.locatePerson)
  const theme = useThemeStore((state) => state.resolved)

  const [creatingPerson, setCreatingPerson] = useState(false)
  const [creatingGroup, setCreatingGroup] = useState(false)

  const groupById = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups])

  /** 成员数按主群体统计，与画布显示规则一致 */
  const memberCountByGroup = useMemo(() => {
    const counts = new Map<string, number>()
    for (const person of persons) {
      const primaryGroupId = person.groupIds[0]
      if (primaryGroupId) counts.set(primaryGroupId, (counts.get(primaryGroupId) ?? 0) + 1)
    }
    return counts
  }, [persons])

  const filteredPersons = useMemo(() => filterPersons(persons, searchQuery), [persons, searchQuery])
  const { grouped, ungrouped } = useMemo(() => partitionPersons(filteredPersons), [filteredPersons])

  const searching = searchQuery.trim().length > 0

  const handleCreatePerson = (name: string, gender: Gender | null) => {
    const result = createPerson(name, gender)
    if (result.ok) {
      setCreatingPerson(false)
      locatePerson(result.value.id)
      toast.success(`已创建「${result.value.name}」`)
    }
    return result
  }

  const handleCreateGroup = (name: string) => {
    const result = createGroup(name)
    if (result.ok) {
      setCreatingGroup(false)
      selectGroup(result.value.id)
      toast.success(`已创建群体「${result.value.name}」`)
    }
    return result
  }

  if (collapsed) {
    return (
      <aside
        className="nm-material flex w-16 shrink-0 flex-col items-center gap-1.5 border-r border-border/70 py-3"
        aria-label="项目导航（已收起）"
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="展开左栏"
          title="展开左栏"
          onClick={() => setSidebarCollapsed(false)}
        >
          <PanelLeftOpen aria-hidden="true" />
        </Button>
        <div className="my-1 h-px w-8 bg-border" aria-hidden="true" />
        <div
          className="flex size-8 items-center justify-center rounded-[9px] bg-primary/12 text-xs font-semibold text-primary"
          title={`《${project.name}》`}
        >
          {project.name.slice(0, 1)}
        </div>
        <RailButton
          icon={<Users className="size-4" aria-hidden="true" />}
          label={`人物 ${persons.length} 人`}
          onClick={() => setSidebarCollapsed(false)}
        />
        <RailButton
          icon={<Boxes className="size-4" aria-hidden="true" />}
          label={`群体 ${groups.length} 个`}
          onClick={() => setSidebarCollapsed(false)}
        />
        <div className="mt-auto">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="展开左栏并搜索"
            title="展开左栏并搜索"
            onClick={() => setSidebarCollapsed(false)}
          >
            <Search aria-hidden="true" />
          </Button>
        </div>
      </aside>
    )
  }

  return (
    <aside
      className="nm-material flex w-72 shrink-0 flex-col border-r border-border/70"
      aria-label="项目导航"
    >
      <div className="space-y-3 px-4 pt-4 pb-3">
        <div className="flex items-start justify-between gap-2">
          <ProjectSwitcher />
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="收起左栏"
            title="收起左栏"
            onClick={() => setSidebarCollapsed(true)}
          >
            <PanelLeftClose aria-hidden="true" />
          </Button>
        </div>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              // 回车定位到第一个匹配的人物；画布会把视口移过去并高亮
              if (event.key !== 'Enter') return
              const first = filteredPersons[0]
              if (!first) return
              event.preventDefault()
              locatePerson(first.id)
            }}
            placeholder="搜索姓名或别名"
            aria-label="搜索人物姓名或别名"
            className="pr-8 pl-8"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清除搜索"
              className="absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2 py-2">
        <section aria-label="群体列表">
          <SectionHeader
            title={`群体 · ${groups.length}`}
            actionLabel="新增群体"
            onAction={() => setCreatingGroup(true)}
          />
          {creatingGroup && (
            <InlineCreate
              placeholder="群体名称，回车创建"
              ariaLabel="新群体名称"
              onSubmit={handleCreateGroup}
              onCancel={() => setCreatingGroup(false)}
            />
          )}
          <ul className="space-y-0.5">
            {groups.map((group) => {
              const active = selection?.type === 'group' && selection.id === group.id
              const color = resolveGroupColor(group.color, theme)
              return (
                <li key={group.id}>
                  <button
                    type="button"
                    onClick={() => selectGroup(group.id)}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-[9px] px-2 py-1.5 text-left text-[13px] transition-colors duration-150 hover:bg-fill active:bg-fill-hover',
                      active && 'bg-primary/12 text-primary',
                    )}
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: color,
                        boxShadow: `0 0 0 3px ${withAlpha(color, 0.16)}`,
                      }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">{group.name}</span>
                    <span
                      className={cn(
                        'text-[11px] tabular-nums',
                        active ? 'text-primary/80' : 'text-muted-foreground',
                      )}
                    >
                      {memberCountByGroup.get(group.id) ?? 0}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        <section aria-label="人物列表">
          <SectionHeader
            title={`人物 · ${filteredPersons.length}/${persons.length}`}
            actionLabel="新增人物"
            onAction={() => setCreatingPerson(true)}
          />
          {creatingPerson && (
            <InlineCreatePerson
              onSubmit={handleCreatePerson}
              onCancel={() => setCreatingPerson(false)}
            />
          )}

          {filteredPersons.length === 0 ? (
            <div className="mx-2 mt-2 rounded-xl border border-dashed border-border px-3 py-4 text-center">
              <p className="text-xs text-muted-foreground">
                没有匹配「{searchQuery.trim()}」的人物
              </p>
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setSearchQuery('')}>
                清除搜索
              </Button>
            </div>
          ) : (
            <div className="mt-1 space-y-3">
              {(grouped.length > 0 || !searching) && (
                <PersonList
                  title={`已分组 · ${grouped.length}`}
                  persons={grouped}
                  emptyText="暂无已分组人物"
                  groupById={groupById}
                  selectionId={selection?.type === 'person' ? selection.id : null}
                  onSelect={locatePerson}
                  theme={theme}
                />
              )}
              {(ungrouped.length > 0 || !searching) && (
                <PersonList
                  title={`未分组 · ${ungrouped.length}`}
                  persons={ungrouped}
                  emptyText="暂无未分组人物"
                  groupById={groupById}
                  selectionId={selection?.type === 'person' ? selection.id : null}
                  onSelect={locatePerson}
                  theme={theme}
                />
              )}
            </div>
          )}
        </section>
      </div>

      <p className="border-t border-border/70 px-4 py-2 text-[11px] leading-4 text-muted-foreground">
        修改会自动保存在本机浏览器；顶栏「导出」可备份 JSON
      </p>
    </aside>
  )
}

function RailButton({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`${label}，展开左栏`}
      title={label}
      onClick={onClick}
    >
      {icon}
    </Button>
  )
}

function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string
  actionLabel: string
  onAction: () => void
}) {
  return (
    <div className="flex items-center justify-between px-2 pb-1">
      <h2 className="text-[11px] font-semibold tracking-[0.02em] text-muted-foreground">{title}</h2>
      <Button
        variant="ghost"
        size="icon-xs"
        title={actionLabel}
        aria-label={actionLabel}
        onClick={onAction}
      >
        <Plus aria-hidden="true" />
      </Button>
    </div>
  )
}

function InlineCreate({
  placeholder,
  ariaLabel,
  onSubmit,
  onCancel,
}: {
  placeholder: string
  ariaLabel: string
  onSubmit: (value: string) => CreateResult<unknown>
  onCancel: () => void
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    const result = onSubmit(value)
    if (!result.ok) setError(result.error)
  }

  return (
    <div className="mx-2 mt-1 mb-2 space-y-1">
      <div className="flex items-center gap-1">
        <Input
          autoFocus
          value={value}
          aria-label={ariaLabel}
          placeholder={placeholder}
          aria-invalid={Boolean(error) || undefined}
          onChange={(event) => {
            setValue(event.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              submit()
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              onCancel()
            }
          }}
          className="h-8 text-[13px]"
        />
        <Button size="icon-sm" variant="ghost" aria-label="取消新建" onClick={onCancel}>
          <X aria-hidden="true" />
        </Button>
      </div>
      {error && (
        <p className="text-[11px] text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** 人物就地新建：姓名必填，性别可选（建议填写但不阻断快速录入） */
function InlineCreatePerson({
  onSubmit,
  onCancel,
}: {
  onSubmit: (name: string, gender: Gender | null) => CreateResult<unknown>
  onCancel: () => void
}) {
  const [value, setValue] = useState('')
  const [gender, setGender] = useState<Gender | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    const result = onSubmit(value, gender)
    if (!result.ok) setError(result.error)
  }

  return (
    <div className="mx-2 mt-1 mb-2 space-y-1.5">
      <div className="flex items-center gap-1">
        <Input
          autoFocus
          value={value}
          aria-label="新人物姓名"
          placeholder="人物姓名，回车创建"
          aria-invalid={Boolean(error) || undefined}
          onChange={(event) => {
            setValue(event.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              submit()
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              onCancel()
            }
          }}
          className="h-8 text-[13px]"
        />
        <Button size="icon-sm" variant="ghost" aria-label="取消新建" onClick={onCancel}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] text-muted-foreground">性别</span>
        <SegmentedControl
          ariaLabel="新人物性别"
          size="sm"
          value={gender ?? 'unknown'}
          onChange={(next) => setGender(next === 'unknown' ? null : next)}
          options={[
            { value: 'unknown', label: '未设置' },
            { value: 'male', label: '♂' },
            { value: 'female', label: '♀' },
          ]}
        />
        <span className="text-[10px] text-muted-foreground">建议填写</span>
      </div>
      {error && (
        <p className="text-[11px] text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function PersonList({
  title,
  persons,
  emptyText,
  groupById,
  selectionId,
  onSelect,
  theme,
}: {
  title: string
  persons: Person[]
  emptyText: string
  groupById: Map<string, Group>
  selectionId: string | null
  onSelect: (id: string) => void
  theme: 'light' | 'dark'
}) {
  return (
    <div>
      <h3 className="px-2 pb-1 text-[10px] font-semibold tracking-[0.04em] text-muted-foreground/80">
        {title}
      </h3>
      {persons.length === 0 ? (
        <p className="px-2 text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="space-y-0.5">
          {persons.map((person) => {
            const primaryGroup = person.groupIds[0] ? groupById.get(person.groupIds[0]) : undefined
            const color = primaryGroup
              ? resolveGroupColor(primaryGroup.color, theme)
              : resolveGroupColor(UNGROUPED_COLOR, theme)
            const active = selectionId === person.id
            const subtitle = [
              primaryGroup?.name,
              person.aliases.length > 0 ? `别名 ${person.aliases.join('、')}` : null,
            ]
              .filter(Boolean)
              .join(' · ')

            return (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => onSelect(person.id)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-[9px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-fill active:bg-fill-hover',
                    active && 'bg-primary/12',
                  )}
                >
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                    style={{ backgroundColor: withAlpha(color, 0.14), color }}
                    aria-hidden="true"
                  >
                    {person.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        'block truncate text-[13px] leading-[18px]',
                        active && 'font-medium text-primary',
                      )}
                    >
                      {person.name}
                    </span>
                    <span className="block truncate text-[11px] leading-[15px] text-muted-foreground">
                      {subtitle || '未分组'}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
