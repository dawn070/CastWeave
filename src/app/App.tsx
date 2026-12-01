import { useEffect } from 'react'

import { GraphCanvas } from '@/components/graph/graph-canvas'
import { KeyboardShortcuts } from '@/components/common/keyboard-shortcuts'
import { AppHeader } from '@/components/layout/app-header'
import { DetailsPanel } from '@/components/layout/details-panel'
import { LeftSidebar } from '@/components/layout/left-sidebar'
import { UnsavedChangesDialog } from '@/components/layout/unsaved-changes-dialog'
import { RelationDialog } from '@/components/relation/relation-dialog'
import { Toaster } from '@/components/ui/sonner'
import { startThemeSync } from '@/stores/theme-store'

export function App() {
  // 应用已保存的主题，并在「跟随系统」时监听系统配色变化
  useEffect(() => startThemeSync(), [])

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background text-foreground">
      <AppHeader />
      <div className="relative flex min-h-0 flex-1">
        <LeftSidebar />
        <GraphCanvas />
        <DetailsPanel />
      </div>
      <UnsavedChangesDialog />
      <RelationDialog />
      <KeyboardShortcuts />
      <Toaster position="top-center" offset={8} visibleToasts={3} duration={3000} />
    </div>
  )
}
