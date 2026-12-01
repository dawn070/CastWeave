import { describe, expect, it } from 'vitest'

import { autoLayout } from '@/lib/auto-layout'
import {
  groupBoxFor,
  personRect,
  primaryGroupOf,
  rectsOverlap,
  type Point,
  type Rect,
} from '@/lib/graph-layout'
import { fixtureGroups, fixturePersons, fixtureRelations } from '@/test/fixtures/graph-fixture'

const input = {
  persons: fixturePersons,
  groups: fixtureGroups,
  relations: fixtureRelations,
}

const keys = (positions: Map<string, Point>) => [...positions.keys()]

function overlappingPairs(positions: Map<string, Point>): string[] {
  const ids = keys(positions)
  const overlaps: string[] = []
  for (let first = 0; first < ids.length; first++) {
    for (let second = first + 1; second < ids.length; second++) {
      const a = positions.get(ids[first])!
      const b = positions.get(ids[second])!
      if (rectsOverlap(personRect(a), personRect(b)))
        overlaps.push(`${ids[first]} / ${ids[second]}`)
    }
  }
  return overlaps
}

function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  )
}

describe('验收数据规模', () => {
  it('30 个人物 / 5 个群体 / 40 条关系', () => {
    expect(fixturePersons).toHaveLength(30)
    expect(fixtureGroups).toHaveLength(5)
    expect(fixtureRelations).toHaveLength(40)
  })
})

describe('自动布局：可读性', () => {
  it('所有人物都有坐标，且两两不重叠', async () => {
    const { positions } = await autoLayout(input)

    expect(positions.size).toBe(30)
    expect(overlappingPairs(positions)).toEqual([])
  })

  it('每个群体都有区域，区域互不相交', async () => {
    const { groupBoxes } = await autoLayout(input)

    expect(groupBoxes.size).toBe(5)
    const entries = [...groupBoxes.entries()]
    for (let first = 0; first < entries.length; first++) {
      for (let second = first + 1; second < entries.length; second++) {
        expect(
          rectsOverlap(entries[first][1], entries[second][1]),
          `${entries[first][0]} 与 ${entries[second][0]} 区域重叠`,
        ).toBe(false)
      }
    }
  })

  it('群体区域包含其全部成员，且与推导规则一致', async () => {
    const { positions, groupBoxes } = await autoLayout(input)

    for (const group of fixtureGroups) {
      const box = groupBoxes.get(group.id)!
      const members = fixturePersons.filter((person) => primaryGroupOf(person) === group.id)

      expect(members.length).toBeGreaterThan(0)
      for (const member of members) {
        expect(contains(box, personRect(positions.get(member.id)!))).toBe(true)
      }
      expect(box).toEqual(groupBoxFor(members.map((member) => positions.get(member.id)!)))
    }
  })

  it('相同输入得到相同坐标（布局确定，可重复验收）', async () => {
    const first = await autoLayout(input)
    const second = await autoLayout(input)

    expect(keys(second.positions).sort()).toEqual(keys(first.positions).sort())
    for (const [id, point] of first.positions) {
      expect(second.positions.get(id), `${id} 两次布局坐标不一致`).toEqual(point)
    }
  })
})

describe('自动布局：稳定性', () => {
  it('pinned 节点坐标在重新布局后保持不变', async () => {
    const pinned = new Map<string, Point>([
      ['person_g1_1', { x: 2400, y: 200 }],
      ['person_g1_2', { x: 2600, y: 200 }],
      ['person_g1_3', { x: 2500, y: 320 }],
    ])

    const { positions } = await autoLayout({ ...input, pinned })

    for (const [id, point] of pinned) {
      expect(positions.get(id), `${id} 被重新布局移动了`).toEqual(point)
    }
  })

  it('pinned 之外的节点不会压在 pinned 节点或彼此身上', async () => {
    const pinned = new Map<string, Point>([
      ['person_g1_1', { x: 2400, y: 200 }],
      ['person_g1_2', { x: 2560, y: 200 }],
    ])

    const { positions } = await autoLayout({ ...input, pinned })
    const overlaps = overlappingPairs(positions).filter((pair) => {
      const involved = pair.split(' / ')
      return involved.some((id) => !pinned.has(id))
    })

    expect(overlaps).toEqual([])
  })
})
