import { describe, expect, it } from 'vitest'

import {
  GRAPH_NODE_HEIGHT,
  GRAPH_NODE_WIDTH,
  groupBoxFor,
  hiddenPersonIds,
  isCrossGroupRelation,
  labelAnchor,
  layoutPositions,
  personRect,
  primaryGroupOf,
  rectsOverlap,
  relationEndpoints,
} from '@/lib/graph-layout'
import type { NodeLayout, Person, Relation } from '@/types/models'

const person = (id: string, groupIds: string[]): Person => ({
  id,
  projectId: 'p',
  name: id,
  aliases: [],
  groupIds,
  description: '',
  notes: '',
})

const relation = (id: string, sourceId: string, targetId: string, directed = false): Relation => ({
  id,
  projectId: 'p',
  sourceId,
  targetId,
  type: '朋友',
  directed,
  notes: '',
})

describe('节点与重叠判定', () => {
  it('节点矩形使用固定宽高', () => {
    expect(personRect({ x: 10, y: 20 })).toEqual({
      x: 10,
      y: 20,
      width: GRAPH_NODE_WIDTH,
      height: GRAPH_NODE_HEIGHT,
    })
  })

  it('只有实际相交才算重叠，边贴边不算', () => {
    const base = personRect({ x: 0, y: 0 })

    expect(rectsOverlap(base, personRect({ x: GRAPH_NODE_WIDTH, y: 0 }))).toBe(false)
    expect(rectsOverlap(base, personRect({ x: GRAPH_NODE_WIDTH - 1, y: 0 }))).toBe(true)
    expect(rectsOverlap(base, personRect({ x: 0, y: GRAPH_NODE_HEIGHT }))).toBe(false)
    expect(rectsOverlap(base, personRect({ x: 0, y: GRAPH_NODE_HEIGHT - 1 }))).toBe(true)
  })
})

describe('群体区域推导', () => {
  it('成员包围盒外扩内边距，顶部再留标题高度', () => {
    const box = groupBoxFor([{ x: 100, y: 100 }])

    expect(box).not.toBeNull()
    // 24 内边距 + 36 标题
    expect(box!.x).toBe(100 - 24)
    expect(box!.y).toBe(100 - 24 - 36)
    expect(box!.width).toBe(GRAPH_NODE_WIDTH + 48)
    expect(box!.height).toBe(GRAPH_NODE_HEIGHT + 48 + 36)
  })

  it('没有成员时不产生区域', () => {
    expect(groupBoxFor([])).toBeNull()
  })
})

describe('画布状态映射', () => {
  const layouts: NodeLayout[] = [
    { personId: 'a', projectId: 'p', x: 10, y: 20, pinned: false },
    { personId: 'b', projectId: 'p', x: 30, y: 40, pinned: true },
  ]

  it('坐标转换不丢人、不改数值', () => {
    const positions = layoutPositions(layouts)

    expect(positions.get('a')).toEqual({ x: 10, y: 20 })
    expect(positions.get('b')).toEqual({ x: 30, y: 40 })
  })

  it('只隐藏主群体被折叠的人物，次要群体折叠不影响显示', () => {
    const persons = [person('a', ['g1', 'g2']), person('b', ['g2']), person('c', [])]

    expect([...hiddenPersonIds(persons, ['g1'])]).toEqual(['a'])
    // c 未分组、b 以 g2 为主群体
    expect([...hiddenPersonIds(persons, ['g2'])]).toEqual(['b'])
    expect(hiddenPersonIds(persons, []).size).toBe(0)
  })

  it('跨群体关系按双方主群体是否相同判断', () => {
    const personById = new Map([
      ['a', person('a', ['g1'])],
      ['b', person('b', ['g1', 'g2'])],
      ['c', person('c', ['g2'])],
      ['d', person('d', [])],
    ])

    expect(primaryGroupOf(personById.get('b')!)).toBe('g1')
    expect(isCrossGroupRelation(relation('r1', 'a', 'b'), personById)).toBe(false)
    expect(isCrossGroupRelation(relation('r2', 'a', 'c'), personById)).toBe(true)
    expect(isCrossGroupRelation(relation('r3', 'a', 'd'), personById)).toBe(true)
  })
})

describe('边标签避让', () => {
  const source = { x: 0, y: 0 }
  const target = { x: 0, y: 300 }

  it('默认取曲线中点，附近没有节点时不被推开', () => {
    const box = labelAnchor('夫妻', source, target, 0, [])

    expect(box.x + box.width / 2).toBeCloseTo(0, 5)
    expect(box.y + box.height / 2).toBeCloseTo(150, 5)
  })

  it('中点压在人物节点上时沿曲线换一个不冲突的位置', () => {
    const blocker = { x: -72, y: 130, width: 144, height: 56 }
    const box = labelAnchor('夫妻', source, target, 0, [blocker])

    expect(rectsOverlap(box, blocker)).toBe(false)
    expect(box.y + box.height / 2).not.toBeCloseTo(150, 1)
  })

  it('曲线全程都被占用时退回中点，不会抛错', () => {
    const wall = { x: -500, y: -500, width: 2000, height: 2000 }
    const box = labelAnchor('夫妻', source, target, 0, [wall])

    expect(box.y + box.height / 2).toBeCloseTo(150, 5)
  })

  it('短边两端都有节点时，标签沿法线推到节点旁边', () => {
    // 上下相邻的两个节点，中点正好落在两者的间隙里
    const sourcePoint = { x: 0, y: 0 }
    const targetPoint = { x: 0, y: 100 }
    const obstacles = [
      { x: -72, y: -28, width: 144, height: 56 },
      { x: -72, y: 72, width: 144, height: 56 },
    ]

    const box = labelAnchor('夫妻', sourcePoint, targetPoint, 0, obstacles)

    expect(obstacles.some((rect) => rectsOverlap(box, rect))).toBe(false)
  })

  it('标签比两端节点的间隙更宽时，推到节点行外，不遮挡卡片', () => {
    // 现实中「父亲的保姆」这类长标签：两张卡片只隔十几像素，没有横向空间
    const sourcePoint = { x: 0, y: 0 }
    const targetPoint = { x: 160, y: 25 }
    const obstacles = [
      { x: -72, y: -28, width: 144, height: 56 },
      { x: 88, y: -3, width: 144, height: 56 },
    ]

    const box = labelAnchor('父亲的保姆', sourcePoint, targetPoint, 0, obstacles)

    expect(obstacles.some((rect) => rectsOverlap(box, rect))).toBe(false)
  })

  it('平行边的第二个标签会避开第一个标签', () => {
    const first = labelAnchor('订婚', source, target, -28, [])
    const second = labelAnchor('同事', source, target, 28, [first])

    expect(rectsOverlap(first, second)).toBe(false)
  })
})

describe('关系线端点', () => {
  const onBorder = (point: { x: number; y: number }, topLeft: { x: number; y: number }) => {
    const rect = personRect(topLeft)
    const near = 2.01
    const onVertical =
      (Math.abs(point.x - (rect.x - near)) < 0.02 ||
        Math.abs(point.x - (rect.x + rect.width + near)) < 0.02) &&
      point.y >= rect.y - near &&
      point.y <= rect.y + rect.height + near
    const onHorizontal =
      (Math.abs(point.y - (rect.y - near)) < 0.02 ||
        Math.abs(point.y - (rect.y + rect.height + near)) < 0.02) &&
      point.x >= rect.x - near &&
      point.x <= rect.x + rect.width + near
    return onVertical || onHorizontal
  }

  it('人物在右侧时，连线接在左人的右边与右人的左边', () => {
    const { source: start, target: end } = relationEndpoints({ x: 0, y: 0 }, { x: 300, y: 0 }, 0)

    expect(start).toEqual({ x: GRAPH_NODE_WIDTH + 2, y: GRAPH_NODE_HEIGHT / 2 })
    expect(end).toEqual({ x: 300 - 2, y: GRAPH_NODE_HEIGHT / 2 })
  })

  it('人物在下方时，连线接在下方与上方，而不是继续走左右', () => {
    const { source: start, target: end } = relationEndpoints({ x: 0, y: 0 }, { x: 0, y: 300 }, 0)

    expect(start).toEqual({ x: GRAPH_NODE_WIDTH / 2, y: GRAPH_NODE_HEIGHT + 2 })
    expect(end).toEqual({ x: GRAPH_NODE_WIDTH / 2, y: 298 })
  })

  it('斜向关系接在最近的边上，且端点都在卡片边框外', () => {
    const from = { x: 0, y: 0 }
    const to = { x: 300, y: 300 }
    const { source: start, target: end } = relationEndpoints(from, to, 0)

    expect(onBorder(start, from)).toBe(true)
    expect(onBorder(end, to)).toBe(true)
    // 斜对角时应落在下边与上边，而不是左右两边
    expect(start.y).toBe(GRAPH_NODE_HEIGHT + 2)
    expect(end.y).toBe(300 - 2)
  })

  it('平行关系的偏移会让端点沿边框错开', () => {
    const positive = relationEndpoints({ x: 0, y: 0 }, { x: 300, y: 0 }, 28)
    const negative = relationEndpoints({ x: 0, y: 0 }, { x: 300, y: 0 }, -28)

    expect(positive.source).not.toEqual(negative.source)
    expect(positive.target).not.toEqual(negative.target)
    expect(positive.source.y).toBeGreaterThan(GRAPH_NODE_HEIGHT / 2)
    expect(negative.source.y).toBeLessThan(GRAPH_NODE_HEIGHT / 2)
  })
})
