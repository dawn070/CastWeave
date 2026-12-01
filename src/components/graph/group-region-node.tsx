import { useViewport, type Node, type NodeProps } from '@xyflow/react'
import { ChevronRight, Move } from 'lucide-react'
import { useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

import { selectedPersonIds } from '@/lib/selection'
import { withAlpha } from '@/lib/group-palette'
import { cn } from '@/lib/utils'
import { useProjectStore } from '@/stores/project-store'
import { useThemeStore } from '@/stores/theme-store'
import { useUiStore } from '@/stores/ui-store'

export interface GroupRegionData extends Record<string, unknown> {
  groupId: string
  name: string
  color: string
  memberCount: number
  collapsed: boolean
  /** 选中（含多选）：标题条描边提示 */
  selected: boolean
  /** 折叠状态下，搜索命中的成员在此区域内的提示 */
  highlighted: boolean
}

export type GroupRegionNodeType = Node<GroupRegionData, 'groupRegion'>

/**
 * 群体区域：位置与尺寸由成员包围盒推导（见 graph-layout.groupBoxFor），不是独立数据。
 *
 * - 展开态：极淡填充 + 细虚线 + 标题条；区域主体不接收指针事件，
 *   画布平移与点空白清除选中保持可用；标题条可单击选中、ctrl+点击多选、拖动整组；
 * - 折叠态：固定尺寸卡片，成员与相关关系线隐藏，点击卡片展开。
 */
export function GroupRegionNode({ data }: NodeProps<GroupRegionNodeType>) {
  const toggleGroupCollapsed = useUiStore((state) => state.toggleGroupCollapsed)
  const selectGroup = useUiStore((state) => state.selectGroup)
  const toggleGroupSelection = useUiStore((state) => state.toggleGroupSelection)
  const moveNodesBy = useProjectStore((state) => state.moveNodesBy)
  const commitNodesDrag = useProjectStore((state) => state.commitNodesDrag)
  const { zoom } = useViewport()
  const theme = useThemeStore((state) => state.resolved)

  const [dragging, setDragging] = useState(false)

  /**
   * 标题条按下：直接在 window 上挂指针监听，拖动结束移除。
   * 不用 pointer capture，也不等 React 状态更新后再挂监听 —— 按下后的第一帧移动就不会丢。
   * 指针位移是屏幕像素，成员坐标是画布坐标，按当前缩放到回画布单位。
   */
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()

    const ui = useUiStore.getState()
    const project = useProjectStore.getState()
    // 拖动集合 = 当前多选展开的人物 ∪ 被拖动群体自己的成员
    const targets = new Set(
      selectedPersonIds([ui.selection, ...ui.additionalSelection], project.persons),
    )
    for (const person of project.persons) {
      if (person.groupIds[0] === data.groupId) targets.add(person.id)
    }
    const ids = [...targets]
    project.beginHistory()

    let lastX = event.clientX
    let lastY = event.clientY
    let moved = false
    setDragging(true)

    const handleMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - lastX) / zoom
      const dy = (moveEvent.clientY - lastY) / zoom
      if (dx === 0 && dy === 0) return
      lastX = moveEvent.clientX
      lastY = moveEvent.clientY
      moved = true
      moveNodesBy(ids, dx, dy)
    }

    const handleEnd = () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleEnd)
      window.removeEventListener('pointercancel', handleEnd)
      setDragging(false)
      if (moved) {
        commitNodesDrag(ids)
        useProjectStore.getState().commitHistory()
        return
      }
      // 没有移动 → 当作点击：ctrl 切换多选，普通点击单选
      useProjectStore.getState().cancelHistory()
      if (event.ctrlKey || event.metaKey) toggleGroupSelection(data.groupId)
      else selectGroup(data.groupId)
    }

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleEnd)
    window.addEventListener('pointercancel', handleEnd)
  }

  if (data.collapsed) {
    return (
      <button
        type="button"
        onClick={() => {
          toggleGroupCollapsed(data.groupId)
          selectGroup(data.groupId)
        }}
        title={`展开「${data.name}」`}
        className={cn(
          'nodrag nm-material-strong flex h-full w-full flex-col justify-center gap-1 rounded-2xl border border-border/70 px-4 text-left shadow-card transition-[box-shadow,transform] duration-150 hover:shadow-float',
          data.selected && 'ring-2 ring-primary/45',
          data.highlighted && 'ring-2 ring-search/60',
        )}
      >
        <span className="flex items-center gap-2">
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{
              backgroundColor: data.color,
              boxShadow: `0 0 0 3px ${data.color}24`,
            }}
            aria-hidden="true"
          />
          <span className="truncate text-[13px] font-semibold">{data.name}</span>
          <ChevronRight
            className="ml-auto size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </span>
        <span className="text-[11px] text-muted-foreground">
          已折叠 · {data.memberCount} 人 · 点击展开
        </span>
      </button>
    )
  }

  return (
    <div
      className={cn(
        'group/region h-full w-full rounded-[18px] border border-dashed',
        data.selected && 'ring-2 ring-primary/40',
      )}
      style={{
        borderColor: withAlpha(data.color, theme === 'dark' ? 0.45 : 0.4),
        backgroundColor: withAlpha(data.color, theme === 'dark' ? 0.08 : 0.04),
      }}
    >
      <div
        className={cn(
          'nodrag nopan flex h-9 items-center gap-2 px-3 select-none',
          dragging ? 'cursor-grabbing' : 'cursor-move',
        )}
        // 区域主体是 pointer-events: none，这里单独打开，只有标题条能接住指针
        style={{ pointerEvents: 'auto' }}
        title="单击选中，ctrl+点击多选，拖动可移动选中项与这组成员"
        onPointerDown={handlePointerDown}
      >
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: data.color }}
          aria-hidden="true"
        />
        <span className="truncate text-[11.5px] font-semibold text-foreground">{data.name}</span>
        <span className="text-[10.5px] tabular-nums text-muted-foreground">
          {data.memberCount} 人
        </span>
        <Move
          className="ml-auto size-3 shrink-0 text-muted-foreground/60 opacity-0 transition-opacity group-hover/region:opacity-100"
          aria-hidden="true"
        />
      </div>
    </div>
  )
}
