import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from '@xyflow/react'

export type RelationEdgeData = {
  label: string
  directed: boolean
  parallel: number
} & Record<string, unknown>

export type RelationEdgeType = Edge<RelationEdgeData, 'relation'>

/** index 0 走中线，1 往上弯，2 往下弯，3 更往上……用于同一对人物的多条关系。 */
function curvatureFor(index: number): number {
  if (index === 0) return 0.22
  const step = Math.ceil(index / 2)
  return (index % 2 === 1 ? 1 : -1) * (0.22 + step * 0.22)
}

export default function RelationEdge(props: EdgeProps<RelationEdgeType>) {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data, selected } = props
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: curvatureFor(data?.parallel ?? 0),
  })

  return (
    <>
      <BaseEdge path={path} markerEnd={markerEnd} style={{ stroke: selected ? '#2563eb' : '#94a3b8', strokeWidth: selected ? 2 : 1.4 }} />
      {data && (
        <EdgeLabelRenderer>
          <div
            className="edge-label"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
