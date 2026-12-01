import cytoscape from 'cytoscape'
import fcose from 'cytoscape-fcose'
import type { Group, Person, Relation } from '../data'
import type { Point } from './storage'

const flag = globalThis as { __novelmapFcose?: boolean }
if (!flag.__novelmapFcose) {
  cytoscape.use(fcose)
  flag.__novelmapFcose = true
}

export interface ClusterLayout {
  positions: Record<string, Point>
  ms: number
}

interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function boundsOf(points: Point[]): Bounds {
  return points.reduce<Bounds>(
    (box, point) => ({
      minX: Math.min(box.minX, point.x),
      minY: Math.min(box.minY, point.y),
      maxX: Math.max(box.maxX, point.x),
      maxY: Math.max(box.maxY, point.y),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  )
}

/** 组内用 fcose 布局，返回以原点为中心的相对坐标。 */
function layoutMembers(members: Person[], relationList: Relation[]): Map<string, Point> {
  const ids = new Set(members.map((member) => member.id))
  const cy = cytoscape({
    headless: true,
    styleEnabled: false,
    elements: [
      ...members.map((member) => ({ data: { id: member.id } })),
      ...relationList
        .filter((relation) => ids.has(relation.sourceId) && ids.has(relation.targetId))
        .map((relation) => ({ data: { id: relation.id, source: relation.sourceId, target: relation.targetId } })),
    ],
  })
  cy.layout({
    name: 'fcose',
    animate: false,
    randomize: true,
    fit: false,
    padding: 0,
    idealEdgeLength: () => 120,
    nodeRepulsion: () => 7000,
    nodeSeparation: 140,
  } as never).run()

  const result = new Map<string, Point>()
  if (members.length === 0) return result
  const points: Point[] = []
  cy.nodes().forEach((node) => {
    const position = node.position()
    result.set(node.id(), { x: position.x, y: position.y })
    points.push(position)
  })
  const box = boundsOf(points)
  const center = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
  for (const [id, point] of result) result.set(id, { x: point.x - center.x, y: point.y - center.y })
  cy.destroy()
  return result
}

/**
 * 两阶段聚类布局：
 * 1. 群体（以及无群体人物）在圆环上排布，保证群体区域互不重叠；
 * 2. 每个群体内部用 fcose 布局，再把整簇平移到对应锚点。
 *
 * fcose 不识别 compound 语义（群体成员关系是父子结构而不是边），
 * 所以群组层面的排布需要自己兜底。
 */
export function clusterLayout(
  groupList: Group[],
  personList: Person[],
  relationList: Relation[],
): ClusterLayout {
  const started = performance.now()
  const ungrouped = personList.filter(
    (person) => !groupList.some((group) => person.groupIds.includes(group.id)),
  )
  const slots = [
    ...groupList.map((group) => ({ kind: 'group' as const, id: group.id })),
    ...ungrouped.map((person) => ({ kind: 'person' as const, id: person.id })),
  ]
  // 桌面浏览器画布接近 2:1，圆环会把内容压成正方形导致整体缩小；
  // 这里用 3 列网格给群体分配锚点，宽屏下可用面积更充分。
  const columns = 3
  const colGap = 520
  const rowGap = 400
  const rows = Math.ceil(slots.length / columns)
  const positions: Record<string, Point> = {}

  slots.forEach((slot, index) => {
    const col = index % columns
    const row = Math.floor(index / columns)
    const anchor = {
      x: (col - (Math.min(slots.length, columns) - 1) / 2) * colGap,
      y: (row - (rows - 1) / 2) * rowGap,
    }
    if (slot.kind === 'person') {
      positions[slot.id] = anchor
      return
    }
    const members = personList.filter((person) => person.groupIds.includes(slot.id))
    const inner = layoutMembers(members, relationList)
    for (const member of members) {
      const point = inner.get(member.id) ?? { x: 0, y: 0 }
      positions[member.id] = { x: anchor.x + point.x, y: anchor.y + point.y }
    }
  })

  return { positions, ms: performance.now() - started }
}
