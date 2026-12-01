import { ArrowRight, Minus, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { Section } from '@/components/common/section'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'
import type { Relation } from '@/types/models'

export function RelationDetails({ relation }: { relation: Relation }) {
  const persons = useProjectStore((state) => state.persons)
  const deleteRelation = useProjectStore((state) => state.deleteRelation)
  const openRelationEdit = useUiStore((state) => state.openRelationEdit)
  const selectPerson = useUiStore((state) => state.selectPerson)
  const clearAfterDelete = useUiStore((state) => state.clearAfterDelete)

  const [confirmOpen, setConfirmOpen] = useState(false)

  const source = persons.find((person) => person.id === relation.sourceId)
  const target = persons.find((person) => person.id === relation.targetId)
  const sourceName = source?.name ?? '已删除人物'
  const targetName = target?.name ?? '已删除人物'

  const handleDelete = () => {
    deleteRelation(relation.id)
    clearAfterDelete()
    toast.success(`已删除关系「${relation.type}」`)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h3 className="text-[17px] leading-6 font-semibold tracking-[-0.01em] break-words">
            {relation.type}
          </h3>
          <p className="text-[11px] text-muted-foreground">
            {relation.directed ? '有向关系：箭头由起点指向终点' : '无向关系：双方对等'}
          </p>
        </div>
        <Badge variant="outline">{relation.directed ? '有向' : '无向'}</Badge>
      </div>

      <div className="space-y-1 rounded-xl border border-border/60 bg-card/60 p-3">
        <button
          type="button"
          onClick={() => source && selectPerson(source.id)}
          className="flex w-full items-center gap-2 rounded-[9px] px-2 py-1.5 text-left text-[13px] transition-colors duration-150 hover:bg-fill"
        >
          <span className="text-[11px] text-muted-foreground">起点</span>
          <span className="truncate font-medium">{sourceName}</span>
        </button>

        <div className="flex items-center gap-2 px-2 text-[11px] text-muted-foreground">
          {relation.directed ? (
            <>
              <ArrowRight className="size-4" aria-hidden="true" />
              <span>有向</span>
            </>
          ) : (
            <>
              <Minus className="size-4" aria-hidden="true" />
              <span>无向</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => target && selectPerson(target.id)}
          className="flex w-full items-center gap-2 rounded-[9px] px-2 py-1.5 text-left text-[13px] transition-colors duration-150 hover:bg-fill"
        >
          <span className="text-[11px] text-muted-foreground">终点</span>
          <span className="truncate font-medium">{targetName}</span>
        </button>
      </div>

      <Section title="关系说明">
        <p className="text-[13px] leading-5 text-muted-foreground">
          {relation.directed
            ? `${sourceName} → ${targetName}（「${relation.type}」）`
            : `${sourceName} — ${targetName}（「${relation.type}」，双方对等）`}
        </p>
      </Section>

      <Section title="备注">
        <p className="text-[13px] leading-5 whitespace-pre-wrap text-muted-foreground">
          {relation.notes || '暂无备注'}
        </p>
      </Section>

      <div className="flex gap-2 border-t border-border/70 pt-4">
        <Button size="sm" onClick={() => openRelationEdit(relation.id)}>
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
        title={`删除关系「${relation.type}」？`}
        description={`删除后，${sourceName} 与 ${targetName} 两位人物仍然保留，只移除这条关系。`}
        confirmLabel="删除关系"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  )
}
