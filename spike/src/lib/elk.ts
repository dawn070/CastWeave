import ELK from 'elkjs/lib/elk.bundled.js'
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api'
import type { Group, Person, Relation } from '../data'
import type { Point } from './storage'

const elk = new ELK()

export const NODE_WIDTH = 150
export const NODE_HEIGHT = 58
const GROUP_PAD = 24
const GROUP_HEADER = 40

export interface GroupBox {
  id: string
  name: string
  x: number
  y: number
  width: number
  height: number
}

export interface LayoutResult {
  /** 群体内人物坐标为相对父节点的坐标；无群体人物为画布坐标 */
  persons: Record<string, Point>
  groups: GroupBox[]
  ms: number
  /** 诊断用：实际送入 ELK 的图（含净结果），便于与 Node 端对比 */
  debug?: { input: ElkNode; output: ElkNode }
}

/**
 * 用 ELK 的 layered 算法做分层布局，并把群体作为 ELK 的子图（hierarchy），
 * 这样同一群体的人物会被排在一起，跨群体关系由 ELK 统一布线。
 */
export async function layoutWithElk(
  groupList: Group[],
  personList: Person[],
  relationList: Relation[],
): Promise<LayoutResult> {
  const started = performance.now()
  const personIds = new Set(personList.map((person) => person.id))
  const isGrouped = (person: Person) => groupList.some((group) => person.groupIds.includes(group.id))

  const children: ElkNode[] = groupList.map((group) => ({
    id: group.id,
    layoutOptions: {
      'elk.padding': `[top=${GROUP_HEADER},left=${GROUP_PAD},bottom=${GROUP_PAD},right=${GROUP_PAD}]`,
    },
    children: personList
      .filter((person) => person.groupIds.includes(group.id))
      .map((person) => ({ id: person.id, width: NODE_WIDTH, height: NODE_HEIGHT })),
  }))

  for (const person of personList) {
    if (!isGrouped(person)) {
      children.push({ id: person.id, width: NODE_WIDTH, height: NODE_HEIGHT })
    }
  }

  const edges: ElkExtendedEdge[] = relationList
    .filter((relation) => personIds.has(relation.sourceId) && personIds.has(relation.targetId))
    .map((relation) => ({
      id: relation.id,
      sources: [relation.sourceId],
      targets: [relation.targetId],
    }))

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      // 人物关系图以无向家庭关系为主，layered 会把图拉成 2373x402 的长条；
      // 实测 stress（力导向）在同样数据上是 742x700，更适合本场景。
      'elk.algorithm': 'stress',
      'elk.stress.desiredEdgeLength': '220',
      'elk.spacing.nodeNode': '40',
      'elk.aspectRatio': '1.5',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.padding': '[top=24,left=24,bottom=24,right=24]',
    },
    children,
    edges,
  }

  const result = await elk.layout(graph)

  const positions: Record<string, Point> = {}
  const groupBoxes: GroupBox[] = []
  for (const child of result.children ?? []) {
    const group = groupList.find((item) => item.id === child.id)
    if (group) {
      // ELK 返回的群体子节点坐标已经是相对父节点的，可直接交给 React Flow
      for (const member of child.children ?? []) {
        positions[member.id] = { x: member.x ?? 0, y: member.y ?? 0 }
      }
      groupBoxes.push({
        id: group.id,
        name: group.name,
        x: child.x ?? 0,
        y: child.y ?? 0,
        width: child.width ?? 0,
        height: child.height ?? 0,
      })
    } else {
      positions[child.id] = { x: child.x ?? 0, y: child.y ?? 0 }
    }
  }

  return { persons: positions, groups: groupBoxes, ms: performance.now() - started, debug: { input: graph, output: result } }
}
