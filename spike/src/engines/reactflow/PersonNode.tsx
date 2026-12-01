import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { groupColor, ungroupedColor, type Person } from '../../data'

export type PersonNodeData = { person: Person } & Record<string, unknown>
export type PersonNodeType = Node<PersonNodeData, 'person'>

export default function PersonNode({ data, selected }: NodeProps<PersonNodeType>) {
  const { person } = data
  const color = groupColor(person)
  return (
    <div className={`person-node${selected ? ' selected' : ''}`}>
      <span className="stripe" style={{ background: color }} />
      <Handle type="target" position={Position.Left} style={{ background: color }} />
      <div className="name">{person.name}</div>
      <div className="meta" style={{ color: person.groupIds.length ? undefined : ungroupedColor }}>
        {person.aliases.length > 0 ? person.aliases.join('、') : '无别名'}
        {person.groupIds.length === 0 ? ' · 无群体' : ''}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: color }} />
    </div>
  )
}
