import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import type { CSSProperties } from 'react'

import type { Gender } from '@/types/models'

export interface PersonNodeData extends Record<string, unknown> {
  name: string
  gender?: Gender
  groupName: string | null
  color: string
  aliases: string[]
  /** 选中（含多选）：由画布按 ui-store 计算，不使用 React Flow 的内部选中态 */
  selected: boolean
  /** 搜索命中 */
  highlighted: boolean
  /** 搜索中未命中：降低存在感，突出命中项 */
  dimmed: boolean
}

export type PersonNodeType = Node<PersonNodeData, 'person'>

function handleStyle(color: string) {
  return {
    width: 8,
    height: 8,
    borderRadius: 9999,
    background: 'var(--node-bg)',
    border: `1.5px solid ${color}`,
    boxShadow: '0 0 0 2px var(--node-bg)',
  }
}

/**
 * 人物节点（144×56）：iOS 卡片质感 + 群体色点 + 姓名 + 群体名。
 * 颜色之外始终有群体文字，不靠颜色单独传达信息。
 */
export function PersonNode({ data }: NodeProps<PersonNodeType>) {
  return (
    <div
      className="nm-person-node"
      data-selected={data.selected || undefined}
      data-highlighted={data.highlighted || undefined}
      data-dimmed={data.dimmed || undefined}
      style={{ '--node-accent': data.color } as CSSProperties}
      title={data.aliases.length > 0 ? `别名：${data.aliases.join('、')}` : undefined}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={handleStyle(data.color)}
        title="从另一个人物的圆点拖到这里"
      />
      <span className="nm-person-dot" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1 text-[13px] leading-[17px] font-semibold tracking-[-0.005em]">
          <span className="min-w-0 truncate">{data.name}</span>
          {data.gender && (
            <span
              className="shrink-0 text-[12px] leading-none"
              style={{
                color: data.gender === 'male' ? 'var(--gender-male)' : 'var(--gender-female)',
              }}
              title={data.gender === 'male' ? '性别：男' : '性别：女'}
              aria-label={data.gender === 'male' ? '男性' : '女性'}
            >
              {data.gender === 'male' ? '♂' : '♀'}
            </span>
          )}
        </p>
        <p className="truncate text-[10.5px] leading-[14px] text-muted-foreground">
          {data.groupName ?? '未分组'}
        </p>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        style={handleStyle(data.color)}
        title="从这里拖到另一个人物以建立关系"
      />
    </div>
  )
}
