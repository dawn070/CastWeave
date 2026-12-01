import { describe, expect, it } from 'vitest'

import { normalizePersonDraft } from '@/lib/drafts'
import type { GroupDraft } from '@/lib/drafts'
import type { PersonDraft } from '@/lib/drafts'
import type { RelationDraft } from '@/lib/relations'
import { validateGroupDraft, validatePersonDraft, validateRelationDraft } from '@/lib/validation'
import type { Group, Person, Relation } from '@/types/models'

const persons: Person[] = [
  {
    id: 'person_a',
    projectId: 'project_test',
    name: '樱木千鹤',
    aliases: ['千鹤'],
    groupIds: ['group_sakuraki'],
    description: '',
    notes: '',
  },
  {
    id: 'person_b',
    projectId: 'project_test',
    name: 'Kaga',
    aliases: ['加贺'],
    groupIds: [],
    description: '',
    notes: '',
  },
]

const groups: Group[] = [
  { id: 'group_a', projectId: 'project_test', name: '樱木家', type: 'family', color: '#2563eb' },
]

function personDraft(overrides: Partial<PersonDraft> = {}): PersonDraft {
  return {
    name: '',
    gender: null,
    aliases: [],
    groupIds: [],
    description: '',
    notes: '',
    ...overrides,
  }
}

describe('validatePersonDraft', () => {
  it('姓名为空时报错', () => {
    expect(validatePersonDraft(personDraft({ name: '   ' }), persons).name).toBe('请输入人物姓名')
  })

  it('同名人物报错（忽略大小写与首尾空格）', () => {
    expect(validatePersonDraft(personDraft({ name: ' kaga ' }), persons).name).toBe(
      '已存在同名人物',
    )
  })

  it('姓名与其他人物别名冲突时报错', () => {
    expect(validatePersonDraft(personDraft({ name: '千鹤' }), persons).name).toBe(
      '该名称已被其他人物用作别名',
    )
  })

  it('编辑自己时不与自己冲突', () => {
    expect(
      validatePersonDraft(
        personDraft({ name: '樱木千鹤', aliases: ['千鹤'] }),
        persons,
        'person_a',
      ),
    ).toEqual({})
  })

  it('别名不能与自己的姓名相同', () => {
    expect(
      validatePersonDraft(personDraft({ name: '新人', aliases: ['新人'] }), persons).aliases,
    ).toBe('别名不能与姓名相同')
  })

  it('别名重复时报错', () => {
    expect(
      validatePersonDraft(personDraft({ name: '新人', aliases: ['小新', '小新'] }), persons)
        .aliases,
    ).toBe('别名「小新」重复')
  })

  it('别名已被其他人物使用时指出占用者', () => {
    expect(
      validatePersonDraft(personDraft({ name: '新人', aliases: ['千鹤'] }), persons).aliases,
    ).toBe('别名「千鹤」已被「樱木千鹤」使用')
  })

  it('合法草稿通过校验', () => {
    expect(
      validatePersonDraft(
        personDraft({ name: '新人', aliases: ['小新'], groupIds: ['group_a'] }),
        persons,
      ),
    ).toEqual({})
  })
})

describe('normalizePersonDraft', () => {
  it('去首尾空格、去空别名、去重并移除与姓名相同的别名', () => {
    const normalized = normalizePersonDraft(
      personDraft({
        name: '  新人  ',
        aliases: [' 小新 ', '', '小新', '新人'],
        groupIds: ['group_a', 'group_b'],
        description: '  简介  ',
        notes: '  备注  ',
      }),
    )

    expect(normalized).toEqual({
      name: '新人',
      gender: null,
      aliases: ['小新'],
      groupIds: ['group_a', 'group_b'],
      description: '简介',
      notes: '备注',
    })
  })
})

describe('validateGroupDraft', () => {
  const groupDraft = (overrides: Partial<GroupDraft> = {}): GroupDraft => ({
    name: '',
    type: 'other',
    color: '#2563eb',
    ...overrides,
  })

  it('名称为空时报错', () => {
    expect(validateGroupDraft(groupDraft(), groups).name).toBe('请输入群体名称')
  })

  it('同名群体报错', () => {
    expect(validateGroupDraft(groupDraft({ name: ' 樱木家 ' }), groups).name).toBe('已存在同名群体')
  })

  it('编辑自己时不与自己冲突', () => {
    expect(validateGroupDraft(groupDraft({ name: '樱木家' }), groups, 'group_a')).toEqual({})
  })
})

describe('validateRelationDraft', () => {
  const relations: Relation[] = [
    {
      id: 'relation_ab',
      projectId: 'project_test',
      sourceId: 'person_a',
      targetId: 'person_b',
      type: '夫妻',
      directed: false,
      notes: '',
    },
  ]

  const relationDraft = (overrides: Partial<RelationDraft> = {}): RelationDraft => ({
    sourceId: 'person_a',
    targetId: 'person_b',
    type: '夫妻',
    directed: false,
    notes: '',
    ...overrides,
  })

  it('合法关系通过校验', () => {
    expect(validateRelationDraft(relationDraft({ type: '朋友' }), persons, relations)).toEqual({})
  })

  it('起点或终点不存在时报错', () => {
    expect(
      validateRelationDraft(relationDraft({ sourceId: '' }), persons, relations).sourceId,
    ).toBe('请选择起点人物')
    expect(
      validateRelationDraft(relationDraft({ targetId: 'missing' }), persons, relations).targetId,
    ).toBe('请选择终点人物')
  })

  it('不能与自己建立关系', () => {
    expect(
      validateRelationDraft(
        relationDraft({ sourceId: 'person_a', targetId: 'person_a' }),
        persons,
        relations,
      ).targetId,
    ).toBe('不能与同一个人建立关系')
  })

  it('类型为空或过长时报错', () => {
    expect(validateRelationDraft(relationDraft({ type: '  ' }), persons, relations).type).toBe(
      '请选择或输入关系类型',
    )
    expect(
      validateRelationDraft(relationDraft({ type: '很'.repeat(25) }), persons, relations).type,
    ).toBe('关系类型不超过 24 个字符')
  })

  it('完全重复的关系被拒绝：无向关系忽略顺序', () => {
    expect(validateRelationDraft(relationDraft(), persons, relations).type).toBe(
      '这两人之间已有相同关系',
    )
    expect(
      validateRelationDraft(
        relationDraft({ sourceId: 'person_b', targetId: 'person_a' }),
        persons,
        relations,
      ).type,
    ).toBe('这两人之间已有相同关系')
  })

  it('同一对人物的不同类型或反方向有向关系允许保存', () => {
    expect(validateRelationDraft(relationDraft({ type: '朋友' }), persons, relations)).toEqual({})
    expect(
      validateRelationDraft(
        relationDraft({ sourceId: 'person_b', targetId: 'person_a', type: '夫妻', directed: true }),
        persons,
        relations,
      ),
    ).toEqual({})
  })

  it('编辑当前关系时不与自身冲突', () => {
    expect(validateRelationDraft(relationDraft(), persons, relations, 'relation_ab')).toEqual({})
  })
})
