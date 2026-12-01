import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'

import { FormField } from '@/components/common/form-field'
import { AliasField } from '@/components/person/alias-field'
import { GroupMembershipField } from '@/components/person/group-membership-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { normalizePersonDraft } from '@/lib/drafts'
import { hasErrors, validatePersonDraft } from '@/lib/validation'
import type { PersonDraftErrors } from '@/lib/validation'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'
import type { Person } from '@/types/models'

/** 右栏内联编辑：草稿只在保存时写回，取消直接丢弃 */
export function PersonForm({ person }: { person: Person }) {
  const edit = useUiStore((state) => state.edit)
  const updatePersonDraft = useUiStore((state) => state.updatePersonDraft)
  const saveEdit = useUiStore((state) => state.saveEdit)
  const cancelEdit = useUiStore((state) => state.cancelEdit)
  const persons = useProjectStore((state) => state.persons)
  const groups = useProjectStore((state) => state.groups)

  const [errors, setErrors] = useState<PersonDraftErrors>({})

  const session = edit?.type === 'person' && edit.id === person.id ? edit : null
  if (!session) return null
  const draft = session.draft

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const nextErrors = validatePersonDraft(draft, persons, person.id)
    setErrors(nextErrors)
    if (hasErrors(nextErrors)) return
    const name = normalizePersonDraft(draft).name
    saveEdit()
    toast.success(`已保存「${name}」`)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" aria-label="编辑人物">
      <FormField label="姓名" htmlFor="person-name" error={errors.name}>
        <Input
          id="person-name"
          value={draft.name}
          onChange={(event) => {
            updatePersonDraft({ name: event.target.value })
            if (errors.name) setErrors({ ...errors, name: undefined })
          }}
          aria-invalid={Boolean(errors.name) || undefined}
          autoFocus
        />
      </FormField>

      <FormField label="性别" hint="可选，用于过滤不可能的关系">
        <SegmentedControl
          ariaLabel="性别"
          size="sm"
          value={draft.gender ?? 'unknown'}
          onChange={(value) => updatePersonDraft({ gender: value === 'unknown' ? null : value })}
          options={[
            { value: 'unknown', label: '未设置' },
            { value: 'male', label: '♂ 男' },
            { value: 'female', label: '♀ 女' },
          ]}
        />
      </FormField>

      <FormField label="别名" hint="回车添加" error={errors.aliases}>
        <AliasField
          aliases={draft.aliases}
          onChange={(aliases) => {
            updatePersonDraft({ aliases })
            if (errors.aliases) setErrors({ ...errors, aliases: undefined })
          }}
          invalid={Boolean(errors.aliases)}
        />
      </FormField>

      <FormField label="所属群体" hint="可多选">
        <GroupMembershipField
          groups={groups}
          groupIds={draft.groupIds}
          onChange={(groupIds) => updatePersonDraft({ groupIds })}
        />
        <p className="text-[11px] leading-4 text-muted-foreground">
          第一个群体为主群体；画布上只显示主群体，其余群体保留在数据中。
        </p>
      </FormField>

      <FormField label="简介" htmlFor="person-description">
        <Textarea
          id="person-description"
          value={draft.description}
          onChange={(event) => updatePersonDraft({ description: event.target.value })}
          rows={3}
          placeholder="人物身份、性格或主要事迹"
        />
      </FormField>

      <FormField label="备注" htmlFor="person-notes">
        <Textarea
          id="person-notes"
          value={draft.notes}
          onChange={(event) => updatePersonDraft({ notes: event.target.value })}
          rows={3}
          placeholder="仅供自己查看的补充信息"
        />
      </FormField>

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
