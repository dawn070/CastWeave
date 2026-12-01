import { ArrowLeft, ArrowRight, Minus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { Section } from '@/components/common/section'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { relationsForPerson, type RelationDirection } from '@/lib/relations'
import { resolveGroupColor, UNGROUPED_COLOR, withAlpha } from '@/lib/group-palette'
import { useProjectStore } from '@/stores/project-store'
import { useThemeStore } from '@/stores/theme-store'
import { useUiStore } from '@/stores/ui-store'
import type { Person } from '@/types/models'

const DIRECTION_LABELS: Record<RelationDirection, string> = {
  outgoing: '有向 · 指向对方',
  incoming: '有向 · 来自对方',
  undirected: '无向 · 双方对等',
}

export function PersonDetails({ person }: { person: Person }) {
  const groups = useProjectStore((state) => state.groups)
  const persons = useProjectStore((state) => state.persons)
  const relations = useProjectStore((state) => state.relations)
  const deletePerson = useProjectStore((state) => state.deletePerson)
  const startPersonEdit = useUiStore((state) => state.startPersonEdit)
  const selectGroup = useUiStore((state) => state.selectGroup)
  const selectRelation = useUiStore((state) => state.selectRelation)
  const openRelationCreate = useUiStore((state) => state.openRelationCreate)
  const clearAfterDelete = useUiStore((state) => state.clearAfterDelete)
  const theme = useThemeStore((state) => state.resolved)

  const [confirmOpen, setConfirmOpen] = useState(false)

  const personGroups = person.groupIds.flatMap((id) => {
    const group = groups.find((item) => item.id === id)
    return group ? [group] : []
  })
  const primaryGroup = personGroups[0]
  const color = resolveGroupColor(primaryGroup?.color ?? UNGROUPED_COLOR, theme)

  const personRelations = relationsForPerson(relations, person.id).flatMap((item) => {
    const other = persons.find((candidate) => candidate.id === item.otherPersonId)
    return other ? [{ ...item, other }] : []
  })

  const handleDelete = () => {
    deletePerson(person.id)
    clearAfterDelete()
    toast.success(`已删除「${person.name}」`)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold"
          style={{ backgroundColor: withAlpha(color, 0.14), color }}
          aria-hidden="true"
        >
          {person.name.slice(0, 1)}
        </span>
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-semibold break-words">{person.name}</h3>
            {person.gender && (
              <span
                className="shrink-0 text-[13px] leading-none"
                style={{
                  color: person.gender === 'male' ? 'var(--gender-male)' : 'var(--gender-female)',
                }}
                title={person.gender === 'male' ? '性别：男' : '性别：女'}
              >
                {person.gender === 'male' ? '♂' : '♀'}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {person.aliases.length > 0 ? `别名：${person.aliases.join('、')}` : '无别名'}
          </p>
          {!person.gender && (
            <p className="text-[11px] leading-4 text-muted-foreground">
              未填写性别 · 建议补充，建立关系时会自动排除不可能的类型
            </p>
          )}
        </div>
      </div>

      <Section title="所属群体">
        {personGroups.length === 0 ? (
          <p className="text-[13px] leading-5 text-muted-foreground">未加入任何群体</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              {personGroups.map((group, index) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => selectGroup(group.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card px-2 py-1 text-xs transition-colors duration-150 hover:bg-fill"
                >
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: resolveGroupColor(group.color, theme) }}
                    aria-hidden="true"
                  />
                  {group.name}
                  {index === 0 && <span className="text-[10px] text-muted-foreground">主群体</span>}
                </button>
              ))}
            </div>
            {personGroups.length > 1 && (
              <p className="text-xs text-muted-foreground">
                画布上只显示主群体，其余群体仅在此列出。
              </p>
            )}
          </>
        )}
      </Section>

      <Section
        title={`关联关系 · ${personRelations.length}`}
        extra={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openRelationCreate(person.id)}
            disabled={persons.length < 2}
            title={persons.length < 2 ? '至少需要两个人物' : '添加关系'}
          >
            <Plus aria-hidden="true" />
            添加
          </Button>
        }
      >
        {personRelations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-3 py-3 text-xs leading-5 text-muted-foreground">
            <p>还没有关系。</p>
            <p className="mt-1">点击「添加」，或从画布拖动人物的圆点到另一人物。</p>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {personRelations.map(({ relation, other, direction }) => (
              <li key={relation.id}>
                <button
                  type="button"
                  onClick={() => selectRelation(relation.id)}
                  className="flex w-full items-start gap-2 rounded-[9px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-fill"
                >
                  <span
                    className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                    aria-hidden="true"
                  >
                    {direction === 'outgoing' ? (
                      <ArrowRight className="size-3" />
                    ) : direction === 'incoming' ? (
                      <ArrowLeft className="size-3" />
                    ) : (
                      <Minus className="size-3" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[13px]">{other.name}</span>
                      <Badge variant="outline">{relation.type}</Badge>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {DIRECTION_LABELS[direction]}
                      {relation.notes ? ` · ${relation.notes}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="简介">
        <p className="text-[13px] leading-5 whitespace-pre-wrap text-muted-foreground">
          {person.description || '暂无简介'}
        </p>
      </Section>

      <Section title="备注">
        <p className="text-[13px] leading-5 whitespace-pre-wrap text-muted-foreground">
          {person.notes || '暂无备注'}
        </p>
      </Section>

      <div className="flex gap-2 border-t pt-4">
        <Button size="sm" onClick={() => startPersonEdit(person)}>
          <Pencil aria-hidden="true" />
          编辑
        </Button>
        <Button size="sm" variant="outline" onClick={() => setConfirmOpen(true)}>
          <Trash2 aria-hidden="true" />
          删除
        </Button>
        {personGroups.length > 1 && <Badge variant="secondary">多群体</Badge>}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`删除「${person.name}」？`}
        description={
          personRelations.length > 0
            ? `删除后不可恢复。与该人物相关的 ${personRelations.length} 条关系会一并删除，群体归属也会移除。`
            : '删除后不可恢复，该人物的群体归属会移除。'
        }
        confirmLabel="删除人物"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  )
}
