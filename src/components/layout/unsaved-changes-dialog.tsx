import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { useUiStore } from '@/stores/ui-store'

/** 有未保存修改时切换选中对象的确认弹窗，挂在 App 顶层避免受面板滚动影响 */
export function UnsavedChangesDialog() {
  const pendingSelection = useUiStore((state) => state.pendingSelection)
  const confirmPendingSelection = useUiStore((state) => state.confirmPendingSelection)
  const cancelPendingSelection = useUiStore((state) => state.cancelPendingSelection)

  return (
    <ConfirmDialog
      open={pendingSelection !== null}
      onOpenChange={(open) => {
        if (!open) cancelPendingSelection()
      }}
      title="放弃未保存的修改？"
      description="当前对象有尚未保存的修改，切换后将丢失。"
      confirmLabel="放弃修改并切换"
      cancelLabel="继续编辑"
      destructive
      onConfirm={confirmPendingSelection}
    />
  )
}
