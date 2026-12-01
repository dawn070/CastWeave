import type { Group, NodeLayout, Person, Relation } from '@/types/models'

/**
 * 画布几何：节点尺寸、群体区域推导、包围盒与重叠判定。
 *
 * 这里只有纯函数与常量，不依赖 React Flow 或 ELK，便于单测与阶段 5 的 SVG 导出复用。
 * 坐标一律是「画布绝对坐标」，节点的 x/y 是左上角。
 */

export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export const GRAPH_NODE_WIDTH = 144
export const GRAPH_NODE_HEIGHT = 56

/** 群体区域：成员包围盒外扩的内边距，顶部额外留出标题高度 */
export const GROUP_PADDING = 24
export const GROUP_HEADER = 36

/** 群体区域之间的最小空隙，必须大于两倍 GROUP_PADDING，否则区域会相接 */
export const GROUP_GAP = 56

/** 折叠后的群体卡片尺寸（不是成员包围盒） */
export const COLLAPSED_GROUP_WIDTH = 208
export const COLLAPSED_GROUP_HEIGHT = 88

/** 没有主群体（或主群体已失效）的人物组成的虚拟簇，不是群体实体 */
export const UNGROUPED_CLUSTER_ID = '__ungrouped__'

export function primaryGroupOf(person: Person): string | null {
  return person.groupIds[0] ?? null
}

export function personRect(point: Point): Rect {
  return { x: point.x, y: point.y, width: GRAPH_NODE_WIDTH, height: GRAPH_NODE_HEIGHT }
}

/** 相邻（仅接触边）不算重叠，只有实际相交才需要处理 */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

export function boundsOfRects(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const rect of rects) {
    minX = Math.min(minX, rect.x)
    minY = Math.min(minY, rect.y)
    maxX = Math.max(maxX, rect.x + rect.width)
    maxY = Math.max(maxY, rect.y + rect.height)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

export function boundsOfPoints(points: Iterable<Point>): Rect | null {
  return boundsOfRects(Array.from(points, personRect))
}

/**
 * 群体区域由成员包围盒推导，不单独保存：
 * 成员一移动区域就跟着变，不会出现「区域和数据不同步」。
 */
export function groupBoxFor(points: Point[]): Rect | null {
  const bounds = boundsOfPoints(points)
  if (!bounds) return null
  return {
    x: bounds.x - GROUP_PADDING,
    y: bounds.y - GROUP_PADDING - GROUP_HEADER,
    width: bounds.width + GROUP_PADDING * 2,
    height: bounds.height + GROUP_PADDING * 2 + GROUP_HEADER,
  }
}

export function layoutPositions(layouts: NodeLayout[]): Map<string, Point> {
  return new Map(layouts.map((layout) => [layout.personId, { x: layout.x, y: layout.y }]))
}

/** 折叠群体的成员在画布上隐藏，但坐标仍保留：展开后原位恢复 */
export function hiddenPersonIds(persons: Person[], collapsedGroupIds: string[]): Set<string> {
  if (collapsedGroupIds.length === 0) return new Set()
  const collapsed = new Set(collapsedGroupIds)
  return new Set(
    persons
      .filter((person) => {
        const primary = primaryGroupOf(person)
        return primary !== null && collapsed.has(primary)
      })
      .map((person) => person.id),
  )
}

/** 跨群体关系：双方的主群体不同（含未分组）。用于簇排序与叠放顺序 */
export function isCrossGroupRelation(relation: Relation, personById: Map<string, Person>): boolean {
  const source = personById.get(relation.sourceId)
  const target = personById.get(relation.targetId)
  if (!source || !target) return false
  return primaryGroupOf(source) !== primaryGroupOf(target)
}

/** 二次贝塞尔的控制点：垂直偏移用于错开同一对人物之间的多条关系 */
export function edgeControlPoint(source: Point, target: Point, offset: number): Point {
  const dx = target.x - source.x
  const dy = target.y - source.y
  const length = Math.hypot(dx, dy) || 1
  return {
    x: (source.x + target.x) / 2 + (-dy / length) * offset,
    y: (source.y + target.y) / 2 + (dx / length) * offset,
  }
}

/** 矩形中心 → 指向 towards 的射线与矩形（外扩 padding）边界的交点 */
export function rectEdgePoint(rect: Rect, towards: Point, padding = 2): Point {
  const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  const dx = towards.x - center.x
  const dy = towards.y - center.y
  if (dx === 0 && dy === 0) return center
  const halfWidth = rect.width / 2 + padding
  const halfHeight = rect.height / 2 + padding
  const scale = Math.min(
    dx === 0 ? Infinity : halfWidth / Math.abs(dx),
    dy === 0 ? Infinity : halfHeight / Math.abs(dy),
  )
  return { x: center.x + dx * scale, y: center.y + dy * scale }
}

export interface RelationEndpoints {
  source: Point
  target: Point
  /** 二次贝塞尔控制点（含平行边偏移） */
  control: Point
}

/**
 * 关系线端点：从两张卡片的中心连线（含平行边偏移）与各自矩形边框求交。
 *
 * 这样端点可以落在卡片的任意一条边上（上 / 下 / 左 / 右），而不是固定左右；
 * 控制点同时用作二次贝塞尔控制点，保证曲线从端点顺着端点的切线出发。
 * padding 让端点略在边框外，箭头不会被卡片盖住。
 */
export function relationEndpoints(
  sourceTopLeft: Point,
  targetTopLeft: Point,
  offset: number,
  padding = 2,
): RelationEndpoints {
  const sourceCenter = {
    x: sourceTopLeft.x + GRAPH_NODE_WIDTH / 2,
    y: sourceTopLeft.y + GRAPH_NODE_HEIGHT / 2,
  }
  const targetCenter = {
    x: targetTopLeft.x + GRAPH_NODE_WIDTH / 2,
    y: targetTopLeft.y + GRAPH_NODE_HEIGHT / 2,
  }
  const control = edgeControlPoint(sourceCenter, targetCenter, offset)
  return {
    source: rectEdgePoint(personRect(sourceTopLeft), control, padding),
    target: rectEdgePoint(personRect(targetTopLeft), control, padding),
    control,
  }
}

export function quadraticPoint(source: Point, control: Point, target: Point, t: number): Point {
  const rest = 1 - t
  return {
    x: rest * rest * source.x + 2 * rest * t * control.x + t * t * target.x,
    y: rest * rest * source.y + 2 * rest * t * control.y + t * t * target.y,
  }
}

/** 标签胶囊的估算尺寸：用于判断是否压在节点上（渲染尺寸由 CSS 决定，这里是保守估计） */
const LABEL_HEIGHT = 22
const LABEL_PADDING = 18
const LABEL_CHAR_WIDTH = 14
/** 短边（相邻节点）上，中点本身就落在两端节点之间，需要沿法线外推 */
const LABEL_NORMAL_SHIFT = GRAPH_NODE_HEIGHT / 2 + LABEL_HEIGHT / 2 + 6
/**
 * 更远的法线距离：两个节点横向只隔十几像素时，近处候选仍会压到节点；
 * 推到节点外侧一整行之外，才能保证标签不遮挡任何卡片。
 */
const LABEL_FAR_SHIFT = GRAPH_NODE_HEIGHT + LABEL_HEIGHT + 20
/** 候选位置：先试曲线上不同位置，再试沿法线推开，最后推到更远的一行外 */
const LABEL_CANDIDATES: Array<{ t: number; shift: number }> = [
  { t: 0.5, shift: 0 },
  { t: 0.5, shift: LABEL_NORMAL_SHIFT },
  { t: 0.5, shift: -LABEL_NORMAL_SHIFT },
  { t: 0.38, shift: 0 },
  { t: 0.62, shift: 0 },
  { t: 0.38, shift: LABEL_NORMAL_SHIFT },
  { t: 0.62, shift: -LABEL_NORMAL_SHIFT },
  { t: 0.5, shift: LABEL_FAR_SHIFT },
  { t: 0.5, shift: -LABEL_FAR_SHIFT },
  { t: 0.26, shift: 0 },
  { t: 0.74, shift: 0 },
]

/**
 * 边标签位置：沿曲线取第一个不压在任何人物节点（以及已放置标签）上的位置。
 * 阶段 4 布局较紧凑，固定取中点会把标签压到节点上（实测 7 处，且都在短边两端）；
 * 候选里加入「沿法线外推」的选项，短边也能把标签放到节点旁边；全部命中时退回中点。
 * 返回标签胶囊的矩形（左上角 + 估算尺寸），调用方据此渲染并继续避让后续标签。
 */
export function labelAnchorOnCurve(
  label: string,
  source: Point,
  control: Point,
  target: Point,
  obstacles: Rect[],
): Rect {
  const width = label.length * LABEL_CHAR_WIDTH + LABEL_PADDING
  const dx = target.x - source.x
  const dy = target.y - source.y
  const length = Math.hypot(dx, dy) || 1
  const normal = { x: -dy / length, y: dx / length }

  for (const candidate of LABEL_CANDIDATES) {
    const point = quadraticPoint(source, control, target, candidate.t)
    const box: Rect = {
      x: point.x + normal.x * candidate.shift - width / 2,
      y: point.y + normal.y * candidate.shift - LABEL_HEIGHT / 2,
      width,
      height: LABEL_HEIGHT,
    }
    if (!obstacles.some((rect) => rectsOverlap(box, rect))) return box
  }

  const fallback = quadraticPoint(source, control, target, 0.5)
  return {
    x: fallback.x - width / 2,
    y: fallback.y - LABEL_HEIGHT / 2,
    width,
    height: LABEL_HEIGHT,
  }
}

/** 以两张卡片中心为端点的标签位置（保留给直接按中心计算的调用方与测试） */
export function labelAnchor(
  label: string,
  source: Point,
  target: Point,
  offset: number,
  obstacles: Rect[],
): Rect {
  return labelAnchorOnCurve(
    label,
    source,
    edgeControlPoint(source, target, offset),
    target,
    obstacles,
  )
}

/** 便于测试与调试：以人物 ID 为键返回所属簇（主群体或未分组虚拟簇） */
export function clusterKeyOf(person: Person, groupIds: Set<string>): string {
  const primary = primaryGroupOf(person)
  return primary !== null && groupIds.has(primary) ? primary : UNGROUPED_CLUSTER_ID
}

/**
 * 逐条放置关系标签：已放下的标签也作为障碍，避免平行关系的标签互相重叠。
 * 画布与 SVG 导出共用，保证导出结果与画布上看到的一致。
 * relations 的传入顺序决定绘制与避让顺序。
 */
export function relationLabelBoxes(
  relations: Relation[],
  positions: Map<string, Point>,
  offsets: Map<string, number>,
  obstacles: Rect[],
): Map<string, Rect> {
  const placed: Rect[] = []
  const boxes = new Map<string, Rect>()

  for (const relation of relations) {
    const source = positions.get(relation.sourceId)
    const target = positions.get(relation.targetId)
    if (!source || !target) continue
    const endpoints = relationEndpoints(source, target, offsets.get(relation.id) ?? 0)
    const box = labelAnchorOnCurve(
      relation.type,
      endpoints.source,
      endpoints.control,
      endpoints.target,
      [...obstacles, ...placed],
    )
    boxes.set(relation.id, box)
    placed.push(box)
  }

  return boxes
}

export function groupIdSet(groups: Group[]): Set<string> {
  return new Set(groups.map((group) => group.id))
}
