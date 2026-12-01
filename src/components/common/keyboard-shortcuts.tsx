import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore, type Selection } from '@/stores/ui-store'

/**
 * 全局键盘快捷键（阶段 6 验收补充）：
 * - Delete / Backspace：删除当前选中项；单个关系或单个人物直接删除，
 *   删除群体或多个人物先弹确认。一次批量删除只产生一条撤销记录。
 * - Ctrl/Cmd + Z：撤回上一步数据修改（CRUD、成员变更、拖动、重新布局、批量删除）。
 *
 * 输入框内的按键不拦截，保留原生文本编辑行为；弹窗打开时也不拦截。
 */

interface DeletePlan {
  personIds: string[]
  groupIds: string[]
  relationIds: string[]
  /** 显式关系 + 因人物删除而级联删除的关系 */
  affectedRelations: number
  requiresConfirm: boolean
}

function buildDeletePlan(): DeletePlan | null {
  const project = useProjectStore.getState()
  const ui = useUiStore.getState()
  const items = [ui.selection, ...ui.additionalSelection].filter(
    (item): item is Exclude<Selection, null> => item !== null,
  )

  const personIds = new Set<string>()
  const groupIds = new Set<string>()
  const relationIds = new Set<string>()

  for (const item of items) {
    if (item.type === 'person' && project.persons.some((person) => person.id === item.id)) {
      personIds.add(item.id)
    } else if (item.type === 'group' && project.groups.some((group) => group.id === item.id)) {
      groupIds.add(item.id)
    } else if (item.type === 'relation' && project.relations.some((r) => r.id === item.id)) {
      relationIds.add(item.id)
    }
  }

  if (personIds.size + groupIds.size + relationIds.size === 0) return null

  let affectedRelations = relationIds.size
  for (const relation of project.relations) {
    if (personIds.has(relation.sourceId) || personIds.has(relation.targetId)) {
      affectedRelations += 1
    }
  }

  return {
    personIds: [...personIds],
    groupIds: [...groupIds],
    relationIds: [...relationIds],
    affectedRelations,
    requiresConfirm: groupIds.size > 0 || personIds.size > 1,
  }
}

function summaryOf(plan: DeletePlan): string {
  const parts: string[] = []
  if (plan.personIds.length > 0) parts.push(`${plan.personIds.length} 个人物`)
  if (plan.groupIds.length > 0) parts.push(`${plan.groupIds.length} 个群体`)
  if (plan.affectedRelations > 0) parts.push(`${plan.affectedRelations} 条关系`)
  return parts.join('、')
}

export function KeyboardShortcuts() {
  const [pending, setPending] = useState<DeletePlan | null>(null)
  const pendingRef = useRef<DeletePlan | null>(null)

  const openConfirm = useCallback((plan: DeletePlan) => {
    pendingRef.current = plan
    setPending(plan)
  }, [])

  const closeConfirm = useCallback(() => {
    pendingRef.current = null
    setPending(null)
  }, [])

  const runDelete = useCallback(
    (plan: DeletePlan) => {
      const counts = useProjectStore.getState().deleteItems({
        personIds: plan.personIds,
        groupIds: plan.groupIds,
        relationIds: plan.relationIds,
      })
      if (counts.persons + counts.groups + counts.relations === 0) return
      useUiStore.getState().clearAfterDelete()
      closeConfirm()
      toast.success(`已删除 ${summaryOf(plan)}`, {
        description: '按 Ctrl+Z 可撤回',
      })
    },
    [closeConfirm],
  )

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return

      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return
      }
      // 只拦截「打开中」的弹窗 / 菜单；Radix 退场动画可能让已关闭的节点短时间留在 DOM 里
      if (
        document.querySelector(
          '[role="alertdialog"][data-state="open"], [role="dialog"][data-state="open"], [role="listbox"][data-state="open"], [role="menu"][data-state="open"]',
        )
      ) {
        return
      }

      const ui = useUiStore.getState()
      if (ui.edit || ui.relationDialog || ui.pendingSelection) return

      const modifier = event.ctrlKey || event.metaKey

      if (modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        const undone = useProjectStore.getState().undo()
        if (undone) {
          useUiStore.getState().clearAfterDelete()
          toast.success('已撤回上一步操作')
        } else {
          toast.message('没有可撤回的操作', { id: 'castweave-undo-empty' })
        }
        return
      }

      if (!modifier && !event.altKey && (event.key === 'Delete' || event.key === 'Backspace')) {
        if (pendingRef.current) return
        const plan = buildDeletePlan()
        if (!plan) return
        event.preventDefault()
        if (plan.requiresConfirm) openConfirm(plan)
        else runDelete(plan)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [openConfirm, runDelete])

  return (
    <ConfirmDialog
      open={pending !== null}
      onOpenChange={(open) => {
        if (!open) closeConfirm()
      }}
      title="删除所选项目？"
      description={
        pending
          ? `将删除 ${summaryOf(pending)}。${
              pending.groupIds.length > 0 ? '删除群体只会解除成员归属，不会删除人物。' : ''
            }删除后可按 Ctrl+Z 撤回。`
          : ''
      }
      confirmLabel="删除"
      destructive
      onConfirm={() => pending && runDelete(pending)}
    />
  )
}
