import { describe, expect, it } from 'vitest'

import { GRAPH_NODE_HEIGHT, personRect, rectsOverlap, type Point } from '@/lib/graph-layout'
import { placePerson } from '@/lib/node-placement'
import { fixtureGroups, fixturePersons, fixtureRelations } from '@/test/fixtures/graph-fixture'
import type { Group, Person, Relation } from '@/types/models'

const person = (id: string, groupIds: string[] = []): Person => ({
  id,
  projectId: 'p',
  name: id,
  aliases: [],
  groupIds,
  description: '',
  notes: '',
})

const group: Group = { id: 'g1', projectId: 'p', name: '甲家', type: 'family', color: '#2563eb' }

const relation = (id: string, sourceId: string, targetId: string): Relation => ({
  id,
  projectId: 'p',
  sourceId,
  targetId,
  type: '夫妻',
  directed: false,
  notes: '',
})

const base = {
  groups: [group],
  strategy: 'neighbor' as const,
}

describe('增量放置', () => {
  it('空项目从原点开始', () => {
    expect(
      placePerson({
        personId: 'new',
        groupIds: [],
        persons: [],
        relations: [],
        positions: new Map(),
        ...base,
      }),
    ).toEqual({ x: 0, y: 0 })
  })

  it('有已存在的关系对象时贴近度数最高的那个人', () => {
    const positions = new Map<string, Point>([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 1000, y: 0 }],
      ['c', { x: 1500, y: 0 }],
    ])
    const persons = [person('a'), person('b'), person('c')]

    const point = placePerson({
      personId: 'new',
      groupIds: [],
      persons,
      // b 的度数更高（两条关系），应作为锚点而不是 a
      relations: [relation('r1', 'new', 'a'), relation('r2', 'new', 'b'), relation('r3', 'b', 'c')],
      positions,
      ...base,
    })

    expect(point.x).toBeGreaterThan(positions.get('b')!.x)
    expect(point.y).toBeGreaterThan(positions.get('b')!.y)
  })

  it('没有关系时排到同群体成员包围盒下方', () => {
    const positions = new Map<string, Point>([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 0, y: 100 }],
    ])

    const point = placePerson({
      personId: 'new',
      groupIds: ['g1'],
      persons: [person('a', ['g1']), person('b', ['g1'])],
      relations: [],
      positions,
      ...base,
    })

    expect(point).toEqual({ x: 0, y: 100 + GRAPH_NODE_HEIGHT + 40 })
  })

  it('目标位置被占用时按 (40,40) 外推，避免重叠', () => {
    const occupied = { x: 0, y: 100 + GRAPH_NODE_HEIGHT + 40 }
    const persons = [person('a', ['g1']), person('blocker', ['g1'])]

    const point = placePerson({
      personId: 'new',
      groupIds: ['g1'],
      persons,
      relations: [],
      positions: new Map<string, Point>([
        ['a', { x: 0, y: 0 }],
        ['blocker', occupied],
      ]),
      ...base,
    })

    expect(rectsOverlap(personRect(point), personRect(occupied))).toBe(false)
    expect(point).not.toEqual(occupied)
  })

  it('改主群体时忽略关系，只按新群体归位', () => {
    const positions = new Map<string, Point>([
      ['a', { x: 0, y: 0 }],
      ['partner', { x: 2000, y: 0 }],
    ])
    const persons = [person('a', ['g1']), person('partner', ['g1'])]

    const point = placePerson({
      personId: 'moved',
      groupIds: ['g1'],
      persons,
      relations: [relation('r1', 'moved', 'partner')],
      positions,
      groups: [group],
      strategy: 'cluster',
    })

    // 贴着 a 所在的群体成员块下方，而不是跑到 partner 旁边
    expect(point.x).toBe(0)
    expect(point.y).toBe(GRAPH_NODE_HEIGHT + 40)
  })

  it('30/5/40 验收数据上的新人不会落在任何已有节点上', () => {
    const positions = new Map<string, Point>(
      fixturePersons.map((item, index) => [
        item.id,
        { x: (index % 6) * 200, y: Math.floor(index / 6) * 100 },
      ]),
    )

    const point = placePerson({
      personId: 'person_new',
      groupIds: [fixtureGroups[0].id],
      persons: fixturePersons,
      groups: fixtureGroups,
      relations: fixtureRelations,
      positions,
      strategy: 'neighbor',
    })

    expect(
      fixturePersons.some((item) =>
        rectsOverlap(personRect(point), personRect(positions.get(item.id)!)),
      ),
    ).toBe(false)
  })
})
