import { Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { Section } from '@/components/common/section'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { resolveGroupColor } from '@/lib/group-palette'
import { GROUP_TYPE_LABELS } from '@/lib/group-options'
import { useProjectStore } from '@/stores/project-store'
import { useThemeStore } from '@/stores/theme-store'
import { useUiStore } from '@/stores/ui-store'
import type { Group, Person } from '@/types/models'

export function GroupDetails({ group }: { group: Group }) {
  const persons = useProjectStore((state) => state.persons)
  const deleteGroup = useProjectStore((state) => state.deleteGroup)
  const addMembership = useProjectStore((state) => state.addMembership)
  const removeMembership = useProjectStore((state) => state.removeMembership)
  const startGroupEdit = useUiStore((state) => state.startGroupEdit)
  const selectPerson = useUiStore((state) => state.selectPerson)
  const clearAfterDelete = useUiStore((state) => state.clearAfterDelete)
  const collapsed = useUiStore((state) => state.collapsedGroupIds.includes(group.id))
  const toggleGroupCollapsed = useUiStore((state) => state.toggleGroupCollapsed)
  const theme = useThemeStore((state) => state.resolved)
  const color = resolveGroupColor(group.color, theme)

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [candidateId, setCandidateId] = useState('')

  const primaryMembers = persons.filter((person) => person.groupIds[0] === group.id)
  const secondaryMembers = persons.filter((person) => person.groupIds.indexOf(group.id) > 0)
  const candidates = persons.filter((person) => !person.groupIds.includes(group.id))

  const handleAdd = (personId: string) => {
    const person = persons.find((item) => item.id === personId)
    if (!person) return
    addMembership(personId, group.id)
    setCandidateId('')
    toast.success(`已将「${person.name}」加入「${group.name}」`)
  }

  const handleRemove = (person: Person) => {
    removeMembership(person.id, group.id)
    toast.success(`已将「${person.name}」移出「${group.name}」`)
  }

  const handleDelete = () => {
    deleteGroup(group.id)
    clearAfterDelete()
    toast.success(`已删除群体「${group.name}」`)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span
          className="mt-1 size-3 shrink-0 rounded-full"
          style={{
            backgroundColor: color,
            boxShadow: `0 0 0 3px ${color}24`,
          }}
          aria-hidden="true"
        />
        <div className="min-w-0 space-y-1">
          <h3 className="text-base font-semibold break-words">{group.name}</h3>
          <Badge variant="outline">{GROUP_TYPE_LABELS[group.type]}</Badge>
        </div>
      </div>

      <Section title={`成员 · ${primaryMembers.length + secondaryMembers.length}`}>
        {primaryMembers.length === 0 && secondaryMembers.length === 0 ? (
          <p className="text-[13px] leading-5 text-muted-foreground">暂无成员</p>
        ) : (
          <ul className="space-y-0.5">
            {primaryMembers.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                label="主群体"
                onSelect={selectPerson}
                onRemove={handleRemove}
              />
            ))}
            {secondaryMembers.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                label="次要"
                onSelect={selectPerson}
                onRemove={handleRemove}
              />
            ))}
          </ul>
        )}

        {candidates.length > 0 ? (
          <Select value={candidateId} onValueChange={handleAdd}>
            <SelectTrigger className="mt-2 w-full" aria-label="添加成员">
              <SelectValue placeholder="选择人物加入该群体" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((person) => (
                <SelectItem key={person.id} value={person.id}>
                  {person.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">所有人物都已在本群体中。</p>
        )}

        <p className="text-xs text-muted-foreground">
          名单按「主群体 → 次要群体」排序；移出只解除归属，不删除人物。
        </p>
      </Section>

      <Section title="群体说明">
        <p className="text-[13px] leading-5 text-muted-foreground">
          群体在画布上是极淡的虚线区域，大小随成员位置自动变化；折叠后成员与其关系线隐藏，展开后成员回到原位。
        </p>
        <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/60 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[13px] font-medium">在画布上折叠</p>
            <p className="text-[11px] text-muted-foreground">
              {collapsed ? '当前显示为折叠卡片' : '当前展开显示成员'}
            </p>
          </div>
          <Switch
            checked={collapsed}
            onCheckedChange={() => toggleGroupCollapsed(group.id)}
            aria-label="在画布上折叠该群体"
          />
        </div>
      </Section>

      <div className="flex gap-2 border-t pt-4">
        <Button size="sm" onClick={() => startGroupEdit(group)}>
          <Pencil aria-hidden="true" />
          编辑
        </Button>
        <Button size="sm" variant="outline" onClick={() => setConfirmOpen(true)}>
          <Trash2 aria-hidden="true" />
          删除
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`删除群体「${group.name}」？`}
        description={
          primaryMembers.length + secondaryMembers.length > 0
            ? `删除后，${primaryMembers.length} 名主群体成员与 ${secondaryMembers.length} 名次要成员的该群体归属会被移除，人物本身不会被删除。`
            : '该群体暂无成员，删除后不可恢复。'
        }
        confirmLabel="删除群体"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  )
}

function MemberRow({
  member,
  label,
  onSelect,
  onRemove,
}: {
  member: Person
  label: string
  onSelect: (id: string) => void
  onRemove: (person: Person) => void
}) {
  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onSelect(member.id)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-[9px] px-2 py-1.5 text-left text-[13px] transition-colors duration-150 hover:bg-fill"
      >
        <span className="truncate">{member.name}</span>
        <Badge variant="outline" className="shrink-0">
          {label}
        </Badge>
      </button>
      <button
        type="button"
        onClick={() => onRemove(member)}
        aria-label={`将 ${member.name} 移出该群体`}
        title="移出该群体"
        className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-fill hover:text-foreground"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </li>
  )
}
