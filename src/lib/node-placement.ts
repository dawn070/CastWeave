import {
  boundsOfPoints,
  clusterKeyOf,
  GRAPH_NODE_WIDTH,
  GROUP_GAP,
  groupIdSet,
  personRect,
  rectsOverlap,
  UNGROUPED_CLUSTER_ID,
  type Point,
} from '@/lib/graph-layout'
import type { Group, Person, Relation } from '@/types/models'

/**
 * 增量放置：只计算「一个人」的新坐标，绝不触碰其它节点。
 *
 * 规则（docs/architecture/layout-strategy.md §3）：
 * 1. 有已存在的关系对象时，优先贴着关系最多（度数最高）的那个人放；
 * 2. 否则放到自己所属群体（或未分组簇）成员包围盒的下方；
 * 3. 再否则放到整张图的右侧；
 * 4. 与已有节点重叠时按 (40, 40) 步长外推，最多 20 次。
 *
 * 返回的坐标是未 pinned 的初始位置；用户拖动后才置 pinned。
 */

export interface PlacePersonInput {
  personId: string
  /** 新人物或改主群体后的人物所属群体（第一个是主群体） */
  groupIds: string[]
  /** 已存在的人物，不含本人 */
  persons: Person[]
  groups: Group[]
  relations: Relation[]
  positions: Map<string, Point>
  /** neighbor：贴近关系对象（新建人物）；cluster：只按群体归位（改主群体） */
  strategy?: 'neighbor' | 'cluster'
}

const NEIGHBOR_OFFSET = { x: GRAPH_NODE_WIDTH + 36, y: 120 }
const PEER_GAP = 40
const STEP = { x: 40, y: 40 }
const MAX_STEPS = 20

export function placePerson(input: PlacePersonInput): Point {
  const { personId, groupIds, persons, groups, relations, positions } = input
  const groupIdsSet = groupIdSet(groups)
  const strategy = input.strategy ?? 'neighbor'

  let base: Point | null = null

  if (strategy === 'neighbor') {
    const anchor = strongestAnchor(personId, persons, relations, positions)
    if (anchor) {
      const point = positions.get(anchor)!
      base = { x: point.x + NEIGHBOR_OFFSET.x, y: point.y + NEIGHBOR_OFFSET.y }
    }
  }

  if (!base) {
    const selfKey =
      groupIds[0] !== undefined && groupIdsSet.has(groupIds[0]) ? groupIds[0] : UNGROUPED_CLUSTER_ID
    const peers = persons.filter(
      (person) =>
        person.id !== personId &&
        positions.has(person.id) &&
        clusterKeyOf(person, groupIdsSet) === selfKey,
    )
    const peerBounds = boundsOfPoints(
      peers.map((person) => positions.get(person.id)!).filter(Boolean),
    )
    if (peerBounds) {
      base = { x: peerBounds.x, y: peerBounds.y + peerBounds.height + PEER_GAP }
    }
  }

  if (!base) {
    const allBounds = boundsOfPoints(positions.values())
    base = allBounds
      ? { x: allBounds.x + allBounds.width + GROUP_GAP, y: allBounds.y }
      : { x: 0, y: 0 }
  }

  // 避让已有节点：确定性外推，保证新节点不会压在别人身上
  let point = base
  for (let step = 0; step < MAX_STEPS; step++) {
    const rect = personRect(point)
    const clashes = persons.some((person) => {
      if (person.id === personId) return false
      const other = positions.get(person.id)
      return other ? rectsOverlap(rect, personRect(other)) : false
    })
    if (!clashes) break
    point = { x: point.x + STEP.x, y: point.y + STEP.y }
  }

  return point
}

/** 相连人物中度数最高者（关系条数最多）；同分取先出现的一个，保证确定性 */
function strongestAnchor(
  personId: string,
  persons: Person[],
  relations: Relation[],
  positions: Map<string, Point>,
): string | null {
  const existing = new Set(
    persons.filter((person) => positions.has(person.id)).map((person) => person.id),
  )
  const degree = (id: string) =>
    relations.reduce(
      (count, relation) => count + (relation.sourceId === id || relation.targetId === id ? 1 : 0),
      0,
    )

  let anchor: string | null = null
  for (const relation of relations) {
    const other =
      relation.sourceId === personId
        ? relation.targetId
        : relation.targetId === personId
          ? relation.sourceId
          : null
    if (!other || !existing.has(other)) continue
    if (anchor === null || degree(other) > degree(anchor)) anchor = other
  }
  return anchor
}
