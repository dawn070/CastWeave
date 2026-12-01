import type { ElkNode } from 'elkjs/lib/elk-api'

import { GRAPH_NODE_HEIGHT, GRAPH_NODE_WIDTH, type Point } from '@/lib/graph-layout'
import type { Person, Relation } from '@/types/models'

/**
 * 簇内布局：一个群体（或未分组的虚拟簇）内部用 ELK `stress`。
 *
 * - `stress` 面向无向、非层级的社交关系，比 `layered` 紧凑（见阶段 0 报告 §5.2）；
 * - ELK 只在簇内使用，群体区域由应用层锚点与打包保证，这是阶段 0 确定的两阶段方案；
 * - ELK 约 450 KB（gzip），因此动态 import：首屏不付这个代价。
 */

type ElkConstructor = (typeof import('elkjs/lib/elk.bundled.js'))['default']

let elkPromise: Promise<InstanceType<ElkConstructor>> | null = null

function getElk(): Promise<InstanceType<ElkConstructor>> {
  elkPromise ??= import('elkjs/lib/elk.bundled.js').then((module) => new module.default())
  return elkPromise
}

export type StressLayout = (members: Person[], relations: Relation[]) => Promise<Map<string, Point>>

export async function stressLayout(
  members: Person[],
  relations: Relation[],
): Promise<Map<string, Point>> {
  const positions = new Map<string, Point>()
  if (members.length === 0) return positions
  if (members.length === 1) {
    positions.set(members[0].id, { x: 0, y: 0 })
    return positions
  }

  const memberIds = new Set(members.map((member) => member.id))
  const graph: ElkNode = {
    id: 'cluster',
    layoutOptions: {
      'elk.algorithm': 'stress',
      'elk.stress.desiredEdgeLength': '170',
      'elk.spacing.nodeNode': '32',
      'elk.aspectRatio': '1.6',
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
    },
    children: members.map((member) => ({
      id: member.id,
      width: GRAPH_NODE_WIDTH,
      height: GRAPH_NODE_HEIGHT,
    })),
    edges: relations
      .filter((relation) => memberIds.has(relation.sourceId) && memberIds.has(relation.targetId))
      .map((relation) => ({
        id: relation.id,
        sources: [relation.sourceId],
        targets: [relation.targetId],
      })),
  }

  const elk = await getElk()
  const result = await elk.layout(graph)
  for (const child of result.children ?? []) {
    positions.set(child.id, { x: child.x ?? 0, y: child.y ?? 0 })
  }
  // 防御：ELK 未返回的人物也要有坐标，否则会在画布上消失
  for (const member of members) {
    if (!positions.has(member.id)) positions.set(member.id, { x: 0, y: 0 })
  }
  return positions
}
