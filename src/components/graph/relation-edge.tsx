import { BaseEdge, EdgeLabelRenderer, type Edge, type EdgeProps } from '@xyflow/react'

import type { Point } from '@/lib/graph-layout'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/stores/ui-store'

export interface RelationEdgeData extends Record<string, unknown> {
  label: string
  directed: boolean
  /** 同一对人物之间的多条关系错开的垂直偏移 */
  offset: number
  /** 起点 / 终点：落在卡片最近边的边框交点上，由 graph-layout.relationEndpoints 计算 */
  sourcePoint: Point
  targetPoint: Point
  /** 二次贝塞尔控制点（含平行边偏移） */
  controlPoint: Point
  /** 标签位置（画布坐标），由 canvas 按「不压节点」规则算好 */
  labelX: number
  labelY: number
  /** 跨群体关系：画在上层、线更实，便于辨认 */
  crossGroup: boolean
  notes: string
}

export type RelationEdgeType = Edge<RelationEdgeData, 'relation'>

/**
 * 关系边：二次贝塞尔曲线 + 轻量标签胶囊。
 * 端点是卡片最近边上的点（见 relationEndpoints），不再固定在左右两侧；
 * 平行关系按 edgeOffsets 错开控制点，标签位置由 relationLabelBoxes 计算。
 */
export function RelationEdge({ id, markerEnd, data, selected }: EdgeProps<RelationEdgeType>) {
  const selectRelation = useUiStore((state) => state.selectRelation)
  const source = data?.sourcePoint
  const target = data?.targetPoint
  const control = data?.controlPoint
  if (!source || !target || !control) return null

  const path = `M ${source.x} ${source.y} Q ${control.x} ${control.y} ${target.x} ${target.y}`
  const labelX = data?.labelX ?? 0
  const labelY = data?.labelY ?? 0

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={20}
        style={{
          stroke: selected
            ? 'var(--primary)'
            : data?.crossGroup
              ? 'var(--edge-strong)'
              : 'var(--edge)',
          strokeWidth: selected ? 2 : data?.crossGroup ? 1.7 : 1.3,
          opacity: 1,
        }}
      />
      {data && (
        <EdgeLabelRenderer>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              selectRelation(id)
            }}
            title={data.notes ? `${data.label}：${data.notes}` : data.label}
            aria-label={`关系：${data.label}${data.directed ? '（有向）' : '（无向）'}`}
            className={cn(
              'nm-edge-label nodrag nopan pointer-events-auto absolute rounded-[6px] border border-border/70 px-1.5 py-[1px] text-[10px] leading-[14px] text-muted-foreground transition-colors duration-150 hover:border-border hover:text-foreground',
              selected && 'border-primary/50 bg-primary/10 text-primary',
            )}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {data.label}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
