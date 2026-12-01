import type { CastWeaveProject } from '@/lib/project-file'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

/**
 * 在「业务数据（project-store）」与「展示状态（ui-store）」之上组装完整快照。
 * 存储、导入导出都通过这两个函数取/放数据，避免各处重复拼装。
 */

export function currentSnapshot(): CastWeaveProject {
  const project = useProjectStore.getState()
  const ui = useUiStore.getState()
  return {
    project: project.project,
    groups: project.groups,
    persons: project.persons,
    relations: project.relations,
    layouts: project.layouts,
    viewState: {
      viewport: ui.viewport,
      collapsedGroupIds: ui.collapsedGroupIds,
    },
  }
}

/** 整体替换：业务数据写入 project-store，视图状态与选中态交给 ui-store */
export function applySnapshot(snapshot: CastWeaveProject): void {
  useProjectStore.getState().loadProject(snapshot)
  useUiStore.getState().applyViewState(snapshot.viewState)
}
