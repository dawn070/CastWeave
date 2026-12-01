import {
  boundsOfPoints,
  clusterKeyOf,
  GRAPH_NODE_HEIGHT,
  GROUP_GAP,
  groupBoxFor,
  groupIdSet,
  personRect,
  primaryGroupOf,
  rectsOverlap,
  UNGROUPED_CLUSTER_ID,
  type Point,
  type Rect,
} from '@/lib/graph-layout'
import { stressLayout, type StressLayout } from '@/lib/layout-elk'
import type { Group, Person, Relation } from '@/types/models'

/**
 * 自动布局（两阶段，阶段 0 已确认的方案）：
 *
 * 阶段 A：簇内 ELK stress —— 每个群体内部排一次，未分组人物组成一个虚拟簇；
 * 阶段 B：簇间打包 —— 按跨群体关系的权重排序，再按行打包，保证群体区域互不重叠。
 *
 * 规则（与 docs/architecture/layout-strategy.md 一致）：
 * 1. 只有用户点「重新自动布局」才走这里，普通数据改动不调用；
 * 2. pinned 节点坐标一律不动，同簇内其余成员排到 pinned 块下方；
 * 3. 结果对同一输入确定（相同数据得到相同坐标），便于测试与验收。
 */

export interface AutoLayoutInput {
  persons: Person[]
  groups: Group[]
  relations: Relation[]
  /** personId → 已固定坐标；未出现在这里的人物参与布局 */
  pinned?: Map<string, Point>
}

export interface AutoLayoutResult {
  positions: Map<string, Point>
  /** 群体 ID → 区域；未分组人物没有区域 */
  groupBoxes: Map<string, Rect>
}

export interface Cluster {
  id: string
  members: Person[]
}

interface ClusterFrame {
  cluster: Cluster
  frame: Rect
}

/** pinned 块与同簇未 pin 块之间的间距 */
const BLOCK_GAP = 40
/**
 * 画布可用区域的估计尺寸（1440×900 三栏布局下，中间画布约 960×760）。
 * 只用来在候选列数里挑一个「放进视口后缩得最少」的方案，不影响正确性。
 */
const CANVAS_WIDTH = 960
const CANVAS_HEIGHT = 760
const CANVAS_PADDING = 32
const MAX_PACK_COLUMNS = 4
const SEPARATION_PASSES = 12
const SEPARATION_PUSH_X = 36
const SEPARATION_PUSH_Y = GRAPH_NODE_HEIGHT + 16

export async function autoLayout(
  input: AutoLayoutInput,
  stress: StressLayout = stressLayout,
): Promise<AutoLayoutResult> {
  const { persons, groups, relations } = input
  const pinned = input.pinned ?? new Map<string, Point>()
  const groupIds = groupIdSet(groups)
  const clusters = buildClusters(persons, groups)

  const positions = new Map<string, Point>()
  const free: ClusterFrame[] = []
  const anchored: ClusterFrame[] = []

  for (const cluster of clusters) {
    const pinnedMembers = cluster.members.filter((member) => pinned.has(member.id))
    const freeMembers = cluster.members.filter((member) => !pinned.has(member.id))
    const memberIds = new Set(cluster.members.map((member) => member.id))
    const internal = relations.filter(
      (relation) => memberIds.has(relation.sourceId) && memberIds.has(relation.targetId),
    )

    if (pinnedMembers.length === 0) {
      const local = normalizeToOrigin(await stress(freeMembers, internal))
      for (const [id, point] of local) positions.set(id, point)
      const frame = groupBoxFor([...local.values()])
      if (frame) free.push({ cluster, frame })
      continue
    }

    // 有 pinned 成员的簇原地不动：pinned 保持坐标，其余成员排到 pinned 块下方
    for (const member of pinnedMembers) {
      positions.set(member.id, { ...pinned.get(member.id)! })
    }
    if (freeMembers.length > 0) {
      const freeInternal = internal.filter(
        (relation) => !pinned.has(relation.sourceId) && !pinned.has(relation.targetId),
      )
      const local = normalizeToOrigin(await stress(freeMembers, freeInternal))
      const block = boundsOfPoints(local.values())
      const pinnedBox = boundsOfPoints(pinnedMembers.map((member) => pinned.get(member.id)!))
      if (block && pinnedBox) {
        const origin = {
          x: pinnedBox.x + (pinnedBox.width - block.width) / 2,
          y: pinnedBox.y + pinnedBox.height + BLOCK_GAP,
        }
        for (const [id, point] of local) {
          positions.set(id, { x: point.x + origin.x, y: point.y + origin.y })
        }
      }
    }

    const frame = groupBoxFor(cluster.members.map((member) => positions.get(member.id)!))
    if (frame) anchored.push({ cluster, frame })
  }

  // 未 pin 的簇：先按跨群体关系排序，再打包；整体放在 anchored 区域的右侧
  const anchoredBounds = unionFrames(anchored)
  const packOrigin: Point = anchoredBounds
    ? { x: anchoredBounds.x + anchoredBounds.width + GROUP_GAP, y: anchoredBounds.y }
    : { x: 0, y: 0 }

  const ordered = orderClusters(free, relations, persons, groupIds)
  for (const item of packColumns(ordered, packOrigin)) {
    const dx = item.offset.x - item.frame.x
    const dy = item.offset.y - item.frame.y
    for (const member of item.cluster.members) {
      const point = positions.get(member.id)
      if (point) positions.set(member.id, { x: point.x + dx, y: point.y + dy })
    }
  }

  // 兜底：ELK 之外再保证一次零重叠（pinned 节点不移动）
  separateOverlaps(positions, new Set(pinned.keys()))

  const groupBoxes = new Map<string, Rect>()
  for (const cluster of clusters) {
    if (cluster.id === UNGROUPED_CLUSTER_ID) continue
    const points = cluster.members.flatMap((member) => {
      const point = positions.get(member.id)
      return point ? [point] : []
    })
    const box = groupBoxFor(points)
    if (box) groupBoxes.set(cluster.id, box)
  }

  return { positions, groupBoxes }
}

function buildClusters(persons: Person[], groups: Group[]): Cluster[] {
  const clusters: Cluster[] = groups.map((group) => ({ id: group.id, members: [] }))
  const byId = new Map(clusters.map((cluster) => [cluster.id, cluster]))
  const ungrouped: Cluster = { id: UNGROUPED_CLUSTER_ID, members: [] }

  for (const person of persons) {
    const primary = primaryGroupOf(person)
    // 主群体已失效的人物落到未分组簇，不能被布局漏掉
    const cluster = (primary !== null ? byId.get(primary) : undefined) ?? ungrouped
    cluster.members.push(person)
  }

  return [...clusters, ungrouped].filter((cluster) => cluster.members.length > 0)
}

function normalizeToOrigin(points: Map<string, Point>): Map<string, Point> {
  const bounds = boundsOfPoints(points.values())
  if (!bounds) return points
  const result = new Map<string, Point>()
  for (const [id, point] of points) {
    result.set(id, { x: point.x - bounds.x, y: point.y - bounds.y })
  }
  return result
}

function unionFrames(frames: ClusterFrame[]): Rect | null {
  const bounds = frames.map((item) => item.frame)
  if (bounds.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const rect of bounds) {
    minX = Math.min(minX, rect.x)
    minY = Math.min(minY, rect.y)
    maxX = Math.max(maxX, rect.x + rect.width)
    maxY = Math.max(maxY, rect.y + rect.height)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/**
 * 簇排序：优先让「与已放置簇关系最多」的簇接着排，
 * 使跨群体关系较短、较少相互穿插。
 */
function orderClusters(
  frames: ClusterFrame[],
  relations: Relation[],
  persons: Person[],
  groupIds: Set<string>,
): ClusterFrame[] {
  const clusterOf = new Map(persons.map((person) => [person.id, clusterKeyOf(person, groupIds)]))
  const present = new Set(frames.map((item) => item.cluster.id))
  const weights = new Map<string, Map<string, number>>()

  const bump = (a: string, b: string) => {
    const row = weights.get(a) ?? new Map<string, number>()
    row.set(b, (row.get(b) ?? 0) + 1)
    weights.set(a, row)
  }

  for (const relation of relations) {
    const sourceCluster = clusterOf.get(relation.sourceId)
    const targetCluster = clusterOf.get(relation.targetId)
    if (!sourceCluster || !targetCluster || sourceCluster === targetCluster) continue
    if (!present.has(sourceCluster) || !present.has(targetCluster)) continue
    bump(sourceCluster, targetCluster)
    bump(targetCluster, sourceCluster)
  }

  const weightOf = (a: string, b: string) => weights.get(a)?.get(b) ?? 0
  const remaining = [...frames]
  const placed: string[] = []
  const ordered: ClusterFrame[] = []

  while (remaining.length > 0) {
    let bestIndex = 0
    let bestScore = -1
    remaining.forEach((candidate, index) => {
      let link = 0
      let total = 0
      for (const other of remaining) {
        if (other === candidate) continue
        const weight = weightOf(candidate.cluster.id, other.cluster.id)
        total += weight
        if (placed.includes(other.cluster.id)) link += weight
      }
      const score = link * 1000 + total
      if (score > bestScore) {
        bestScore = score
        bestIndex = index
      }
    })
    const [chosen] = remaining.splice(bestIndex, 1)
    placed.push(chosen.cluster.id)
    ordered.push(chosen)
  }

  return ordered
}

interface PackedCluster {
  cluster: Cluster
  frame: Rect
  offset: Point
}

/**
 * 簇间打包：把簇按连接顺序放进 1..4 列，取「适应视口后缩放最大」的列数。
 * 单列会把图拉成很长的竖条，纯行布局在窄画布里又会缩得很小；
 * 多列（masonry，放进当前最矮的一列）在两种画布比例下都更稳。
 */
function packColumns(frames: ClusterFrame[], origin: Point): PackedCluster[] {
  if (frames.length <= 1) {
    return frames.map((item) => ({
      cluster: item.cluster,
      frame: item.frame,
      offset: { x: origin.x, y: origin.y },
    }))
  }

  let best: { items: PackedCluster[]; scale: number } | null = null
  const maxColumns = Math.min(MAX_PACK_COLUMNS, frames.length)

  for (let columns = 1; columns <= maxColumns; columns++) {
    const candidate = packWithColumnCount(frames, columns, origin)
    if (!best || candidate.scale > best.scale) best = candidate
  }

  return best!.items
}

function packWithColumnCount(
  frames: ClusterFrame[],
  columns: number,
  origin: Point,
): { items: PackedCluster[]; scale: number } {
  const columnHeights = new Array<number>(columns).fill(0)
  const columnWidths = new Array<number>(columns).fill(0)
  const placed: { item: ClusterFrame; column: number; y: number }[] = []

  // 按连接顺序依次放入当前最矮的一列：既控制高度，也大致保留群体之间的相邻关系
  for (const item of frames) {
    let target = 0
    for (let column = 1; column < columns; column++) {
      if (columnHeights[column] < columnHeights[target]) target = column
    }
    const y = columnHeights[target] === 0 ? 0 : columnHeights[target] + GROUP_GAP
    placed.push({ item, column: target, y })
    columnHeights[target] = y + item.frame.height
    columnWidths[target] = Math.max(columnWidths[target], item.frame.width)
  }

  const columnOffsets: number[] = []
  let x = 0
  for (let column = 0; column < columns; column++) {
    columnOffsets.push(x)
    x += columnWidths[column] + GROUP_GAP
  }

  const width = x - GROUP_GAP
  const height = Math.max(...columnHeights)
  const scale = Math.min(
    (CANVAS_WIDTH - CANVAS_PADDING * 2) / Math.max(width, 1),
    (CANVAS_HEIGHT - CANVAS_PADDING * 2) / Math.max(height, 1),
  )

  return {
    scale,
    items: placed.map(({ item, column, y }) => ({
      cluster: item.cluster,
      frame: item.frame,
      offset: { x: origin.x + columnOffsets[column], y: origin.y + y },
    })),
  }
}

/**
 * 确定性解重叠：把非 pinned 节点沿右下方推开，直到没有相交。
 * ELK stress 通常已经保证间距，这一层是防御，也让「不严重重叠」有可断言的保证。
 */
function separateOverlaps(positions: Map<string, Point>, pinned: Set<string>): void {
  const ids = [...positions.keys()]
  for (let pass = 0; pass < SEPARATION_PASSES; pass++) {
    let moved = false
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const firstId = ids[i]
        const secondId = ids[j]
        const first = positions.get(firstId)!
        const second = positions.get(secondId)!
        if (!rectsOverlap(personRect(first), personRect(second))) continue
        const firstPinned = pinned.has(firstId)
        const secondPinned = pinned.has(secondId)
        if (firstPinned && secondPinned) continue
        moved = true
        if (firstPinned) {
          positions.set(secondId, {
            x: second.x + SEPARATION_PUSH_X,
            y: second.y + SEPARATION_PUSH_Y,
          })
        } else {
          positions.set(firstId, {
            x: first.x + SEPARATION_PUSH_X,
            y: first.y + SEPARATION_PUSH_Y,
          })
        }
      }
    }
    if (!moved) break
  }
}
