import type { Node, NodeProps } from '@xyflow/react'

export type GroupNodeData = { name: string } & Record<string, unknown>
export type GroupNodeType = Node<GroupNodeData, 'familyGroup'>

export default function GroupNode({ data }: NodeProps<GroupNodeType>) {
  return (
    <div className="group-node">
      <span className="group-label">{data.name}</span>
    </div>
  )
}
