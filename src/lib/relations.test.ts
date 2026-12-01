import { describe, expect, it } from 'vitest'

import {
  RELATION_CATEGORIES,
  RELATION_PRESETS,
  edgeOffsets,
  genderConflictReason,
  normalizeRelationDraft,
  presetForType,
  relationSignature,
  relationsForPerson,
  type RelationDraft,
} from '@/lib/relations'
import type { Relation } from '@/types/models'

const relation = (overrides: Partial<Relation> & Pick<Relation, 'id'>): Relation => ({
  projectId: 'project_test',
  sourceId: 'person_a',
  targetId: 'person_b',
  type: '夫妻',
  directed: false,
  notes: '',
  ...overrides,
})

const relations: Relation[] = [
  relation({ id: 'r1', sourceId: 'person_a', targetId: 'person_b', type: '夫妻', directed: false }),
  relation({ id: 'r2', sourceId: 'person_a', targetId: 'person_c', type: '父子', directed: true }),
  relation({
    id: 'r3',
    sourceId: 'person_c',
    targetId: 'person_a',
    type: '同事',
    directed: true,
  }),
]

describe('关系预设', () => {
  it('覆盖四个分类，家庭/社会/婚姻/其他都有预设', () => {
    expect(RELATION_CATEGORIES).toHaveLength(4)
    for (const category of RELATION_CATEGORIES) {
      expect(RELATION_PRESETS.some((preset) => preset.category === category.id)).toBe(true)
    }
  })

  it('夫妻默认无向，父子默认有向', () => {
    expect(presetForType('夫妻')?.directed).toBe(false)
    expect(presetForType('父子')?.directed).toBe(true)
    expect(presetForType('自定义关系')).toBeUndefined()
  })
})

describe('relationsForPerson', () => {
  it('按此人的视角给出出向、入向与无向关系', () => {
    const items = relationsForPerson(relations, 'person_a')

    expect(items.map((item) => [item.relation.id, item.otherPersonId, item.direction])).toEqual([
      ['r1', 'person_b', 'undirected'],
      ['r2', 'person_c', 'outgoing'],
      ['r3', 'person_c', 'incoming'],
    ])
  })

  it('无向关系从任一端看都是 undirected，且不包含无关人物', () => {
    expect(relationsForPerson(relations, 'person_b')).toEqual([
      { relation: relations[0], otherPersonId: 'person_a', direction: 'undirected' },
    ])
    expect(relationsForPerson(relations, 'person_missing')).toEqual([])
  })
})

describe('relationSignature', () => {
  it('有向关系区分方向', () => {
    expect(relationSignature({ ...relations[1], sourceId: 'a', targetId: 'b' })).not.toBe(
      relationSignature({ ...relations[1], sourceId: 'b', targetId: 'a' }),
    )
  })

  it('无向关系忽略双方顺序，并忽略类型首尾空格与大小写', () => {
    const forward = relationSignature({
      sourceId: 'a',
      targetId: 'b',
      type: ' Friend ',
      directed: false,
    })
    const backward = relationSignature({
      sourceId: 'b',
      targetId: 'a',
      type: 'friend',
      directed: false,
    })
    expect(forward).toBe(backward)
  })
})

describe('edgeOffsets', () => {
  it('单条关系不偏移', () => {
    expect(edgeOffsets([relations[0]]).get('r1')).toBe(0)
  })

  it('同一对人物的两条关系对称错开', () => {
    const offsets = edgeOffsets([relations[1], relations[2]])
    expect(offsets.get('r2')).toBe(-28)
    expect(offsets.get('r3')).toBe(28)
  })

  it('三条关系时为 -56 / 0 / 56，不同人物对互不影响', () => {
    const third = relation({ id: 'r4', sourceId: 'person_a', targetId: 'person_c', type: '朋友' })
    const offsets = edgeOffsets([relations[1], relations[2], third, relations[0]])

    expect([offsets.get('r2'), offsets.get('r3'), offsets.get('r4')]).toEqual([-56, 0, 56])
    expect(offsets.get('r1')).toBe(0)
  })
})

describe('性别与关系类型', () => {
  it('同性别不能夫妻 / 订婚', () => {
    expect(genderConflictReason('夫妻', 'male', 'male')).toContain('一男一女')
    expect(genderConflictReason('夫妻', 'female', 'female')).toContain('一男一女')
    expect(genderConflictReason('订婚', 'male', 'male')).toContain('一男一女')
    expect(genderConflictReason('夫妻', 'male', 'female')).toBeNull()
    expect(genderConflictReason('夫妻', 'female', 'male')).toBeNull()
  })

  it('父母子女按方向校验', () => {
    expect(genderConflictReason('父女', 'male', 'female')).toBeNull()
    expect(genderConflictReason('父女', 'female', 'male')).toContain('起点为男性')
    expect(genderConflictReason('父子', 'male', 'male')).toBeNull()
    expect(genderConflictReason('父子', 'male', 'female')).toContain('两端都是男性')
    expect(genderConflictReason('母女', 'female', 'female')).toBeNull()
    expect(genderConflictReason('母女', 'male', 'female')).toContain('两端都是女性')
    expect(genderConflictReason('母子', 'female', 'male')).toBeNull()
    expect(genderConflictReason('母子', 'male', 'female')).toContain('起点为女性')
  })

  it('兄弟姐妹按同性别校验', () => {
    expect(genderConflictReason('兄弟', 'male', 'male')).toBeNull()
    expect(genderConflictReason('兄弟', 'male', 'female')).toContain('两端都是男性')
    expect(genderConflictReason('姐妹', 'female', 'female')).toBeNull()
    expect(genderConflictReason('姐妹', 'male', 'female')).toContain('两端都是女性')
  })

  it('任一端性别未知或不相关类型时不限制', () => {
    expect(genderConflictReason('夫妻', undefined, 'male')).toBeNull()
    expect(genderConflictReason('夫妻', 'female', undefined)).toBeNull()
    expect(genderConflictReason('同事', 'male', 'male')).toBeNull()
    expect(genderConflictReason('自定义关系', 'male', 'male')).toBeNull()
  })
})

describe('normalizeRelationDraft', () => {
  it('去掉类型与备注的首尾空格，保留方向与端点', () => {
    const draft: RelationDraft = {
      sourceId: 'a',
      targetId: 'b',
      type: '  救过命  ',
      directed: true,
      notes: '  十年前  ',
    }
    expect(normalizeRelationDraft(draft)).toEqual({
      sourceId: 'a',
      targetId: 'b',
      type: '救过命',
      directed: true,
      notes: '十年前',
    })
  })
})
