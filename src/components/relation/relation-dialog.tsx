import { ArrowRight, Minus } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'

import { FormField } from '@/components/common/form-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  RELATION_CATEGORIES,
  RELATION_PRESETS,
  genderConflictReason,
  isPresetType,
  normalizeRelationDraft,
  type RelationDraft,
} from '@/lib/relations'
import { cn } from '@/lib/utils'
import { hasErrors, validateRelationDraft } from '@/lib/validation'
import type { RelationDraftErrors } from '@/lib/validation'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore, type RelationDialogState } from '@/stores/ui-store'

/** 关系新建 / 编辑弹窗；关闭即丢弃草稿，保存后自动选中该关系 */
export function RelationDialog() {
  const relationDialog = useUiStore((state) => state.relationDialog)
  const closeRelationDialog = useUiStore((state) => state.closeRelationDialog)

  return (
    <Dialog
      open={relationDialog !== null}
      onOpenChange={(open) => {
        if (!open) closeRelationDialog()
      }}
    >
      {relationDialog && (
        <RelationDialogContent
          key={
            relationDialog.mode === 'edit'
              ? relationDialog.relationId
              : `${relationDialog.sourceId}-${relationDialog.targetId}`
          }
          dialog={relationDialog}
        />
      )}
    </Dialog>
  )
}

function RelationDialogContent({ dialog }: { dialog: RelationDialogState }) {
  const persons = useProjectStore((state) => state.persons)
  const relations = useProjectStore((state) => state.relations)
  const createRelation = useProjectStore((state) => state.createRelation)
  const updateRelation = useProjectStore((state) => state.updateRelation)
  const closeRelationDialog = useUiStore((state) => state.closeRelationDialog)
  const selectRelation = useUiStore((state) => state.selectRelation)

  const editing =
    dialog?.mode === 'edit' ? relations.find((item) => item.id === dialog.relationId) : undefined

  const [draft, setDraft] = useState<RelationDraft>(() =>
    editing
      ? {
          sourceId: editing.sourceId,
          targetId: editing.targetId,
          type: editing.type,
          directed: editing.directed,
          notes: editing.notes,
        }
      : {
          sourceId: dialog?.mode === 'create' ? dialog.sourceId : '',
          targetId: dialog?.mode === 'create' ? dialog.targetId : '',
          type: '',
          directed: false,
          notes: '',
        },
  )
  const [custom, setCustom] = useState(() => Boolean(editing && !isPresetType(editing.type)))
  const [errors, setErrors] = useState<RelationDraftErrors>({})

  if (!dialog) return null
  if (dialog.mode === 'edit' && !editing) return null

  const update = (patch: Partial<RelationDraft>) => {
    setDraft((current) => ({ ...current, ...patch }))
  }

  const sourcePerson = persons.find((person) => person.id === draft.sourceId)
  const targetPerson = persons.find((person) => person.id === draft.targetId)
  const sourceName = sourcePerson?.name
  const targetName = targetPerson?.name
  const genderConflict = genderConflictReason(
    draft.type,
    sourcePerson?.gender,
    targetPerson?.gender,
  )
  /** 任一预设被性别排除时显示说明 */
  const genderFiltered = RELATION_PRESETS.some((preset) =>
    Boolean(genderConflictReason(preset.label, sourcePerson?.gender, targetPerson?.gender)),
  )

  /** 改变端点后，如果当前预设变得不可能，清空类型让用户重选 */
  const updateEndpoints = (patch: Partial<Pick<RelationDraft, 'sourceId' | 'targetId'>>) => {
    setDraft((current) => {
      const next = { ...current, ...patch }
      if (!custom) {
        const nextSource = persons.find((person) => person.id === next.sourceId)?.gender
        const nextTarget = persons.find((person) => person.id === next.targetId)?.gender
        if (genderConflictReason(next.type, nextSource, nextTarget)) next.type = ''
      }
      return next
    })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const nextErrors = validateRelationDraft(draft, persons, relations, editing?.id)
    setErrors(nextErrors)
    if (hasErrors(nextErrors)) return

    const values = normalizeRelationDraft(draft)
    // 新建时兜底：即使绕过禁用按钮，也不允许保存与性别冲突的预设关系。
    // 编辑旧关系时允许保留（用户可能后来才补性别），由界面提示不一致。
    if (!editing) {
      const conflict = genderConflictReason(values.type, sourcePerson?.gender, targetPerson?.gender)
      if (conflict) {
        setErrors({ type: conflict })
        return
      }
    }
    if (editing) {
      updateRelation(editing.id, values)
      selectRelation(editing.id)
      closeRelationDialog()
      toast.success('已保存关系')
      return
    }

    const result = createRelation(values)
    if (!result.ok) {
      setErrors({ type: result.error })
      return
    }
    selectRelation(result.value.id)
    closeRelationDialog()
    toast.success('已创建关系')
  }

  return (
    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{editing ? '编辑关系' : '新建关系'}</DialogTitle>
        <DialogDescription>
          有向关系表示箭头从起点指向终点；无向关系表示双方对等。同一对人物可以保存多条不同关系。
        </DialogDescription>
      </DialogHeader>

      <form
        onSubmit={handleSubmit}
        className="space-y-4"
        aria-label={editing ? '编辑关系' : '新建关系'}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="起点人物" htmlFor="relation-source" error={errors.sourceId}>
            <Select
              value={draft.sourceId || undefined}
              onValueChange={(value) => {
                updateEndpoints({ sourceId: value })
                if (errors.sourceId) setErrors({ ...errors, sourceId: undefined })
              }}
            >
              <SelectTrigger id="relation-source" className="w-full">
                <SelectValue placeholder="选择起点" />
              </SelectTrigger>
              <SelectContent>
                {persons.map((person) => (
                  <SelectItem key={person.id} value={person.id}>
                    {person.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="终点人物" htmlFor="relation-target" error={errors.targetId}>
            <Select
              value={draft.targetId || undefined}
              onValueChange={(value) => {
                updateEndpoints({ targetId: value })
                if (errors.targetId) setErrors({ ...errors, targetId: undefined })
              }}
            >
              <SelectTrigger id="relation-target" className="w-full">
                <SelectValue placeholder="选择终点" />
              </SelectTrigger>
              <SelectContent>
                {persons.map((person) => (
                  <SelectItem key={person.id} value={person.id}>
                    {person.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <FormField label="关系类型" hint="常用类型一键选择" error={errors.type}>
          <div className="space-y-2">
            {RELATION_CATEGORIES.map((category) => (
              <div key={category.id} className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">{category.label}</p>
                <div className="flex flex-wrap gap-1.5">
                  {RELATION_PRESETS.filter((preset) => preset.category === category.id).map(
                    (preset) => {
                      const active = !custom && draft.type === preset.label
                      // 两端性别已知且不可能成立时禁用；已选中的旧关系保持可点，避免无法取消
                      const conflict = genderConflictReason(
                        preset.label,
                        sourcePerson?.gender,
                        targetPerson?.gender,
                      )
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          aria-pressed={active}
                          disabled={Boolean(conflict) && !active}
                          title={conflict ?? preset.label}
                          onClick={() => {
                            setCustom(false)
                            update({ type: preset.label, directed: preset.directed })
                            if (errors.type) setErrors({ ...errors, type: undefined })
                          }}
                          className={cn(
                            'h-8 rounded-[8px] border border-border/70 bg-card px-2.5 text-xs transition-colors duration-150 hover:bg-fill disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-card',
                            active && 'border-primary bg-primary/10 text-primary',
                          )}
                        >
                          {preset.label}
                        </button>
                      )
                    },
                  )}
                  {category.id === 'other' && (
                    <button
                      type="button"
                      aria-pressed={custom}
                      onClick={() => {
                        setCustom(true)
                        if (isPresetType(draft.type)) update({ type: '' })
                      }}
                      className={cn(
                        'h-8 rounded-[8px] border border-dashed border-border px-2.5 text-xs transition-colors duration-150 hover:bg-fill',
                        custom && 'border-primary bg-primary/10 text-primary',
                      )}
                    >
                      自定义
                    </button>
                  )}
                </div>
              </div>
            ))}

            {genderFiltered && (
              <p className="text-[11px] leading-4 text-muted-foreground">
                已根据两端性别排除不可能的关系；任一端未填写性别时不限制。
              </p>
            )}
            {genderConflict && (
              <p className="text-[11px] leading-4 text-destructive">
                当前关系与已填性别不一致：{genderConflict}。可以保留旧关系，或改选其他类型。
              </p>
            )}

            {custom && (
              <Input
                value={draft.type}
                onChange={(event) => {
                  update({ type: event.target.value })
                  if (errors.type) setErrors({ ...errors, type: undefined })
                }}
                placeholder="输入自定义关系类型"
                aria-label="自定义关系类型"
                aria-invalid={Boolean(errors.type) || undefined}
                autoFocus
              />
            )}
          </div>
        </FormField>

        <FormField label="方向" hint="箭头由起点指向终点">
          <div role="group" aria-label="关系方向" className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={!draft.directed}
              onClick={() => update({ directed: false })}
              className={cn(
                'flex items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2.5 text-left transition-colors duration-150 hover:bg-fill',
                !draft.directed && 'border-primary bg-primary/10',
              )}
            >
              <Minus className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">无向</span>
                <span className="block text-[11px] text-muted-foreground">双方对等</span>
              </span>
            </button>
            <button
              type="button"
              aria-pressed={draft.directed}
              onClick={() => update({ directed: true })}
              className={cn(
                'flex items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2.5 text-left transition-colors duration-150 hover:bg-fill',
                draft.directed && 'border-primary bg-primary/10',
              )}
            >
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">有向</span>
                <span className="block text-[11px] text-muted-foreground">起点 → 终点</span>
              </span>
            </button>
          </div>
        </FormField>

        <FormField label="备注" htmlFor="relation-notes">
          <Textarea
            id="relation-notes"
            value={draft.notes}
            onChange={(event) => update({ notes: event.target.value })}
            rows={2}
            placeholder="可选，例如：同父异母、十年前结怨"
          />
        </FormField>

        <div className="rounded-xl border border-border/60 bg-fill/50 px-3 py-2 text-[11px] leading-5 text-muted-foreground">
          {sourceName && targetName ? (
            draft.directed ? (
              <span className="flex items-center gap-1.5">
                <span className="font-medium text-foreground">{sourceName}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
                <span className="font-medium text-foreground">{targetName}</span>
                <span>· {draft.type.trim() || '未选择类型'}</span>
              </span>
            ) : (
              <span>
                <span className="font-medium text-foreground">{sourceName}</span>
                <span className="mx-1">— {draft.type.trim() || '未选择类型'} —</span>
                <span className="font-medium text-foreground">{targetName}</span>
              </span>
            )
          ) : (
            '选择起点与终点后，这里会显示关系预览。'
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={closeRelationDialog}>
            取消
          </Button>
          <Button type="submit">{editing ? '保存关系' : '创建关系'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
