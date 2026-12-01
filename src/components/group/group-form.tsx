import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'

import { FormField } from '@/components/common/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { normalizeGroupDraft } from '@/lib/drafts'
import { resolveGroupColor } from '@/lib/group-palette'
import { GROUP_COLORS, GROUP_TYPE_OPTIONS } from '@/lib/group-options'
import { cn } from '@/lib/utils'
import { hasErrors, validateGroupDraft } from '@/lib/validation'
import type { GroupDraftErrors } from '@/lib/validation'
import { useProjectStore } from '@/stores/project-store'
import { useThemeStore } from '@/stores/theme-store'
import { useUiStore } from '@/stores/ui-store'
import type { Group, GroupType } from '@/types/models'

export function GroupForm({ group }: { group: Group }) {
  const edit = useUiStore((state) => state.edit)
  const updateGroupDraft = useUiStore((state) => state.updateGroupDraft)
  const saveEdit = useUiStore((state) => state.saveEdit)
  const cancelEdit = useUiStore((state) => state.cancelEdit)
  const groups = useProjectStore((state) => state.groups)
  const theme = useThemeStore((state) => state.resolved)

  const [errors, setErrors] = useState<GroupDraftErrors>({})

  const session = edit?.type === 'group' && edit.id === group.id ? edit : null
  if (!session) return null
  const draft = session.draft

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const nextErrors = validateGroupDraft(draft, groups, group.id)
    setErrors(nextErrors)
    if (hasErrors(nextErrors)) return
    const name = normalizeGroupDraft(draft).name
    saveEdit()
    toast.success(`已保存「${name}」`)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" aria-label="编辑群体">
      <FormField label="名称" htmlFor="group-name" error={errors.name}>
        <Input
          id="group-name"
          value={draft.name}
          onChange={(event) => {
            updateGroupDraft({ name: event.target.value })
            if (errors.name) setErrors({ ...errors, name: undefined })
          }}
          aria-invalid={Boolean(errors.name) || undefined}
          autoFocus
        />
      </FormField>

      <FormField label="类型" htmlFor="group-type">
        <Select
          value={draft.type}
          onValueChange={(value) => updateGroupDraft({ type: value as GroupType })}
        >
          <SelectTrigger id="group-type" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GROUP_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="颜色" hint="用于列表与画布">
        <div className="flex flex-wrap gap-2">
          {GROUP_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`颜色 ${color}`}
              aria-pressed={draft.color === color}
              onClick={() => updateGroupDraft({ color })}
              className={cn(
                'size-7 rounded-full border-2 transition-transform duration-150 hover:scale-110',
                draft.color === color ? 'border-foreground' : 'border-transparent',
              )}
              style={{ backgroundColor: resolveGroupColor(color, theme) }}
            />
          ))}
        </div>
      </FormField>

      <p className="text-[11px] leading-4 text-muted-foreground">
        成员关系在「人物详情 → 编辑 → 所属群体」中调整，也可在群体详情里快速添加或移出。
      </p>

      <div className="flex gap-2 border-t pt-4">
        <Button type="submit" size="sm">
          保存
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>
          取消
        </Button>
      </div>
    </form>
  )
}
