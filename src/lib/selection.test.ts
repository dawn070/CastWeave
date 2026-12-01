import { describe, expect, it } from 'vitest'

import { selectedPersonIds } from '@/lib/selection'
import { fixtureGroups, fixturePersons } from '@/test/fixtures/graph-fixture'
import type { Person } from '@/types/models'

const person = (id: string, groupIds: string[]): Person => ({
  id,
  projectId: 'p',
  name: id,
  aliases: [],
  groupIds,
  description: '',
  notes: '',
})

const persons = [
  person('a', ['g1']),
  person('b', ['g1', 'g2']),
  person('c', ['g2']),
  person('d', []),
]

describe('selectedPersonIds', () => {
  it('没有选中项时返回空集合', () => {
    expect(selectedPersonIds([], persons)).toEqual([])
    expect(selectedPersonIds([null, undefined], persons)).toEqual([])
  })

  it('选中的人物直接加入，关系不参与', () => {
    expect(
      selectedPersonIds(
        [
          { type: 'person', id: 'd' },
          { type: 'relation', id: 'r1' },
        ],
        persons,
      ),
    ).toEqual(['d'])
  })

  it('选中的群体展开为成员，按主群体归属', () => {
    // c 的主群体是 g2；b 的主群体是 g1，不会因为次要群体 g2 被选中而加入
    expect(selectedPersonIds([{ type: 'group', id: 'g2' }], persons)).toEqual(['c'])
    expect(selectedPersonIds([{ type: 'group', id: 'g1' }], persons)).toEqual(['a', 'b'])
  })

  it('人物与群体重复时只返回一次', () => {
    const ids = selectedPersonIds(
      [
        { type: 'person', id: 'a' },
        { type: 'group', id: 'g1' },
      ],
      persons,
    )
    expect(ids.sort()).toEqual(['a', 'b'])
  })

  it('30/5/40 验收数据上覆盖整个群体', () => {
    const groupId = fixtureGroups[0].id
    const ids = selectedPersonIds([{ type: 'group', id: groupId }], fixturePersons)
    const expected = fixturePersons
      .filter((item) => item.groupIds[0] === groupId)
      .map((item) => item.id)

    expect(ids.sort()).toEqual(expected.sort())
  })
})
