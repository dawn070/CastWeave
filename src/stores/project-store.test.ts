import { beforeEach, describe, expect, it } from 'vitest'

import { mockProject } from '@/data/mock-data'
import type { RelationDraft } from '@/lib/relations'
import { resetStores } from '@/test/reset-stores'
import { useProjectStore } from '@/stores/project-store'

const getState = () => useProjectStore.getState()
const findPerson = (id: string) => getState().persons.find((person) => person.id === id)

beforeEach(resetStores)

describe('人物创建', () => {
  it('只输入姓名即可创建，默认未分组、ID 稳定', () => {
    const result = getState().createPerson('  新人  ')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.name).toBe('新人')
    expect(result.value.id).toMatch(/^person_/)
    expect(result.value.groupIds).toEqual([])
    expect(getState().persons).toHaveLength(21)
    expect(getState().persons.at(-1)?.id).toBe(result.value.id)
  })

  it('同名或与已有别名冲突时拒绝创建', () => {
    const sameName = getState().createPerson('樱木千鹤')
    const aliasConflict = getState().createPerson('千鹤')

    expect(sameName).toEqual({ ok: false, error: '已存在同名人物' })
    expect(aliasConflict).toEqual({ ok: false, error: '该名称已被其他人物用作别名' })
    expect(getState().persons).toHaveLength(20)
  })

  it('创建时可填写性别；不填表示未知', () => {
    const male = getState().createPerson('男性角色', 'male')
    const unknown = getState().createPerson('未知角色')

    expect(male.ok).toBe(true)
    expect(unknown.ok).toBe(true)
    if (!male.ok || !unknown.ok) return
    expect(male.value.gender).toBe('male')
    expect(unknown.value.gender).toBeUndefined()
  })

  it('创建成功会更新项目时间戳', () => {
    getState().createPerson('新人')

    expect(new Date(getState().project.updatedAt).getTime()).toBeGreaterThan(
      new Date(mockProject.updatedAt).getTime(),
    )
  })
})

describe('人物编辑与删除', () => {
  it('保存时清洗姓名与别名，并保留多群体顺序', () => {
    getState().updatePerson('person_chizuru', {
      name: '  樱木千鹤  ',
      gender: null,
      aliases: ['千鹤', '千鹤', '', ' Chizuru '],
      groupIds: ['group_sakuraki', 'group_kurihara'],
      description: '  樱木家女主人。  ',
      notes: '',
    })

    expect(findPerson('person_chizuru')).toMatchObject({
      name: '樱木千鹤',
      aliases: ['千鹤', 'Chizuru'],
      groupIds: ['group_sakuraki', 'group_kurihara'],
      description: '樱木家女主人。',
    })
  })

  it('编辑可设置 / 清除性别', () => {
    getState().updatePerson('person_chizuru', {
      name: '樱木千鹤',
      gender: 'female',
      aliases: [],
      groupIds: [],
      description: '',
      notes: '',
    })
    expect(findPerson('person_chizuru')?.gender).toBe('female')

    getState().updatePerson('person_chizuru', {
      name: '樱木千鹤',
      gender: null,
      aliases: [],
      groupIds: [],
      description: '',
      notes: '',
    })
    expect(findPerson('person_chizuru')?.gender).toBeUndefined()
  })

  it('删除人物后总数减少，其余人物不变', () => {
    getState().deletePerson('person_sakaki')

    expect(getState().persons).toHaveLength(19)
    expect(findPerson('person_sakaki')).toBeUndefined()
    expect(findPerson('person_kaga')).toBeDefined()
  })
})

describe('群体管理', () => {
  it('新建群体默认类型为其他并分配未占用颜色', () => {
    const result = getState().createGroup('新组织')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toMatchObject({ name: '新组织', type: 'other' })
    expect(result.value.color).toMatch(/^#[0-9a-f]{6}$/)
    expect(new Set(getState().groups.map((group) => group.color)).size).toBe(6)
  })

  it('同名群体拒绝创建', () => {
    expect(getState().createGroup(' 樱木家 ')).toEqual({ ok: false, error: '已存在同名群体' })
    expect(getState().groups).toHaveLength(5)
  })

  it('删除群体只移除归属，不删除人物，主群体顺延', () => {
    getState().addMembership('person_chizuru', 'group_kurihara')
    getState().deleteGroup('group_sakuraki')

    expect(getState().groups).toHaveLength(4)
    expect(getState().persons).toHaveLength(20)
    expect(findPerson('person_chizuru')?.groupIds).toEqual(['group_kurihara'])
    expect(findPerson('person_masaya')?.groupIds).toEqual([])
  })
})

describe('人物与多个群体的关联', () => {
  it('可以加入多个群体，并把任意一个设为主群体', () => {
    getState().addMembership('person_chizuru', 'group_kurihara')
    getState().addMembership('person_chizuru', 'group_yamanouchi')
    expect(findPerson('person_chizuru')?.groupIds).toEqual([
      'group_sakuraki',
      'group_kurihara',
      'group_yamanouchi',
    ])

    getState().setPrimaryGroup('person_chizuru', 'group_yamanouchi')
    expect(findPerson('person_chizuru')?.groupIds).toEqual([
      'group_yamanouchi',
      'group_sakuraki',
      'group_kurihara',
    ])
  })

  it('重复加入不会产生重复 ID，移出只删一个归属', () => {
    getState().addMembership('person_chizuru', 'group_kurihara')
    getState().addMembership('person_chizuru', 'group_kurihara')
    expect(findPerson('person_chizuru')?.groupIds).toEqual(['group_sakuraki', 'group_kurihara'])

    getState().removeMembership('person_chizuru', 'group_sakuraki')
    expect(findPerson('person_chizuru')?.groupIds).toEqual(['group_kurihara'])
  })
})

describe('关系管理', () => {
  const draft = (overrides: Partial<RelationDraft> = {}): RelationDraft => ({
    sourceId: 'person_chizuru',
    targetId: 'person_yoichi',
    type: '夫妻',
    directed: false,
    notes: '',
    ...overrides,
  })

  it('创建关系：稳定 ID、写入仓库、更新时间戳', () => {
    const result = getState().createRelation(draft({ type: ' 夫妻 ' }))

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.id).toMatch(/^relation_/)
    expect(result.value.type).toBe('夫妻')
    expect(getState().relations).toHaveLength(1)
    expect(new Date(getState().project.updatedAt).getTime()).toBeGreaterThan(
      new Date(mockProject.updatedAt).getTime(),
    )
  })

  it('同一对人物可以保存多条不同关系，完全重复的会被拒绝', () => {
    getState().createRelation(draft({ type: '夫妻' }))
    getState().createRelation(draft({ type: '父子', directed: true }))

    expect(getState().relations).toHaveLength(2)
    expect(getState().createRelation(draft({ type: '夫妻' }))).toEqual({
      ok: false,
      error: '这两人之间已有相同关系',
    })
  })

  it('不能与自己建立关系', () => {
    expect(getState().createRelation(draft({ targetId: 'person_chizuru' }))).toEqual({
      ok: false,
      error: '不能与同一个人建立关系',
    })
  })

  it('编辑关系可修改类型、方向与备注', () => {
    const result = getState().createRelation(draft())
    if (!result.ok) throw new Error('fixture failed')

    getState().updateRelation(
      result.value.id,
      draft({ type: '同事', directed: true, notes: '十年前' }),
    )

    expect(getState().relations[0]).toMatchObject({
      type: '同事',
      directed: true,
      notes: '十年前',
    })
  })

  it('删除关系只移除关系，人物保留', () => {
    const result = getState().createRelation(draft())
    if (!result.ok) throw new Error('fixture failed')

    getState().deleteRelation(result.value.id)

    expect(getState().relations).toHaveLength(0)
    expect(getState().persons).toHaveLength(20)
  })

  it('删除人物级联删除其作为起点或终点的关系', () => {
    getState().createRelation(draft())
    getState().createRelation(draft({ sourceId: 'person_kaga', targetId: 'person_chizuru' }))
    getState().createRelation(
      draft({ sourceId: 'person_kaga', targetId: 'person_mao', type: '朋友' }),
    )

    getState().deletePerson('person_chizuru')

    expect(getState().relations).toHaveLength(1)
    expect(getState().relations[0]?.sourceId).toBe('person_kaga')
    expect(getState().relations[0]?.targetId).toBe('person_mao')
  })

  it('删除群体不影响人物关系', () => {
    getState().createRelation(draft())
    getState().deleteGroup('group_sakuraki')

    expect(getState().relations).toHaveLength(1)
  })
})

describe('画布坐标与布局稳定性（阶段 4）', () => {
  /** 用固定的初始坐标模拟「已完成一次自动布局」，避免测试依赖 ELK */
  const seedLayouts = () => {
    const layouts = getState().persons.map((person, index) => ({
      personId: person.id,
      projectId: person.projectId,
      x: (index % 5) * 200,
      y: Math.floor(index / 5) * 100,
      pinned: false,
    }))
    getState().applyLayouts(layouts, { touch: false })
    return layouts
  }

  it('拖动中的坐标不更新时间戳，松手才置 pinned 并时间戳更新', () => {
    seedLayouts()
    const before = getState().project.updatedAt

    getState().moveNode('person_chizuru', 500, 600)
    expect(getState().layouts.find((item) => item.personId === 'person_chizuru')).toMatchObject({
      x: 500,
      y: 600,
      pinned: false,
    })

    getState().commitNodeDrag('person_chizuru', 520, 640)
    expect(getState().layouts.find((item) => item.personId === 'person_chizuru')).toMatchObject({
      x: 520,
      y: 640,
      pinned: true,
    })
    expect(new Date(getState().project.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(before).getTime(),
    )
  })

  it('新增人物只追加一个人物坐标，其他人物坐标位移为 0', () => {
    const layouts = seedLayouts()
    const before = new Map(layouts.map((layout) => [layout.personId, { x: layout.x, y: layout.y }]))

    const result = getState().createPerson('新来的人')
    if (!result.ok) throw new Error('fixture failed')

    expect(getState().layouts).toHaveLength(layouts.length + 1)
    for (const [personId, point] of before) {
      const layout = getState().layouts.find((item) => item.personId === personId)!
      expect({ x: layout.x, y: layout.y }, `${personId} 被移动`).toEqual(point)
    }
    const created = getState().layouts.find((item) => item.personId === result.value.id)!
    expect(created.pinned).toBe(false)
  })

  it('新增人物加一条跨群体关系后，所有旧坐标仍然不变', () => {
    const layouts = seedLayouts()
    const before = new Map(layouts.map((layout) => [layout.personId, { x: layout.x, y: layout.y }]))

    const result = getState().createPerson('新来的人')
    if (!result.ok) throw new Error('fixture failed')
    getState().createRelation({
      sourceId: result.value.id,
      targetId: 'person_rie',
      type: '朋友',
      directed: false,
      notes: '',
    })

    for (const [personId, point] of before) {
      const layout = getState().layouts.find((item) => item.personId === personId)!
      expect({ x: layout.x, y: layout.y }, `${personId} 被移动`).toEqual(point)
    }
  })

  it('改主群体只重放这一个人，其他节点坐标不变', () => {
    seedLayouts()
    getState().addMembership('person_chizuru', 'group_kurihara')
    const before = new Map(
      getState().layouts.map((layout) => [layout.personId, { x: layout.x, y: layout.y }]),
    )

    getState().setPrimaryGroup('person_chizuru', 'group_kurihara')

    const moved = getState().layouts.find((item) => item.personId === 'person_chizuru')!
    expect({ x: moved.x, y: moved.y }).not.toEqual(before.get('person_chizuru'))
    for (const [personId, point] of before) {
      if (personId === 'person_chizuru') continue
      const layout = getState().layouts.find((item) => item.personId === personId)!
      expect({ x: layout.x, y: layout.y }, `${personId} 被移动`).toEqual(point)
    }
  })

  it('删除人物同时删除其坐标，其他坐标不变', () => {
    const layouts = seedLayouts()
    const before = new Map(layouts.map((layout) => [layout.personId, { x: layout.x, y: layout.y }]))

    getState().deletePerson('person_chizuru')

    expect(getState().layouts.some((layout) => layout.personId === 'person_chizuru')).toBe(false)
    for (const [personId, point] of before) {
      if (personId === 'person_chizuru') continue
      const layout = getState().layouts.find((item) => item.personId === personId)!
      expect({ x: layout.x, y: layout.y }).toEqual(point)
    }
  })

  it('多选拖动：只平移给定人物，其他节点不动，且不置 pinned', () => {
    const layouts = seedLayouts()
    const before = new Map(layouts.map((layout) => [layout.personId, { x: layout.x, y: layout.y }]))
    const moving = ['person_chizuru', 'person_yoichi', 'person_kaga']

    getState().moveNodesBy(moving, 120, -40)

    for (const person of getState().persons) {
      const layout = getState().layouts.find((item) => item.personId === person.id)!
      const original = before.get(person.id)!
      if (moving.includes(person.id)) {
        expect({ x: layout.x, y: layout.y }).toEqual({
          x: original.x + 120,
          y: original.y - 40,
        })
        expect(layout.pinned).toBe(false)
      } else {
        expect({ x: layout.x, y: layout.y }, `${person.id} 被移动`).toEqual(original)
      }
    }
  })

  it('多选拖动松手后这些人物全部 pinned，时间戳更新', () => {
    seedLayouts()
    const before = getState().project.updatedAt
    const moving = ['person_chizuru', 'person_kaga']

    getState().moveNodesBy(moving, 60, 60)
    getState().commitNodesDrag(moving)

    for (const personId of moving) {
      expect(getState().layouts.find((layout) => layout.personId === personId)?.pinned).toBe(true)
    }
    expect(getState().layouts.find((layout) => layout.personId === 'person_yoichi')?.pinned).toBe(
      false,
    )
    expect(new Date(getState().project.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(before).getTime(),
    )
  })

  it('applyLayouts 默认更新时间戳，首次布局可显式关闭', () => {
    const seeded = seedLayouts()
    const afterSeed = getState().project.updatedAt

    getState().applyLayouts(seeded)
    expect(new Date(getState().project.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(afterSeed).getTime(),
    )
  })
})

describe('撤销', () => {
  it('创建人物后可以撤回，撤回栈清空后返回 false', () => {
    const created = getState().createPerson('撤销测试')
    expect(created.ok).toBe(true)
    expect(getState().persons).toHaveLength(21)

    expect(getState().undo()).toBe(true)
    expect(getState().persons).toHaveLength(20)
    expect(getState().persons.some((person) => person.name === '撤销测试')).toBe(false)
    expect(getState().undo()).toBe(false)
  })

  it('编辑人物后可以撤回姓名与群体归属', () => {
    getState().updatePerson('person_chizuru', {
      name: '改名后',
      gender: null,
      aliases: [],
      groupIds: ['group_kurihara'],
      description: '',
      notes: '',
    })
    expect(findPerson('person_chizuru')?.name).toBe('改名后')

    expect(getState().undo()).toBe(true)
    const restored = findPerson('person_chizuru')
    expect(restored?.name).toBe('樱木千鹤')
    expect(restored?.groupIds).toEqual(['group_sakuraki'])
  })

  it('删除人物后可以撤回人物、关系与坐标', () => {
    const relation = getState().createRelation({
      sourceId: 'person_chizuru',
      targetId: 'person_yoichi',
      type: '夫妻',
      directed: false,
      notes: '',
    })
    if (!relation.ok) throw new Error('fixture failed')
    getState().applyLayouts([
      {
        personId: 'person_chizuru',
        projectId: mockProject.id,
        x: 10,
        y: 20,
        pinned: false,
      },
    ])

    getState().deletePerson('person_chizuru')
    expect(getState().persons).toHaveLength(19)
    expect(getState().relations).toHaveLength(0)
    expect(getState().layouts).toHaveLength(0)

    expect(getState().undo()).toBe(true)
    expect(getState().persons).toHaveLength(20)
    expect(getState().relations).toHaveLength(1)
    expect(getState().layouts[0]).toMatchObject({ personId: 'person_chizuru', x: 10, y: 20 })
  })

  it('拖动事务：begin / move / commit 后撤回恢复坐标', () => {
    getState().applyLayouts([
      {
        personId: 'person_chizuru',
        projectId: mockProject.id,
        x: 5,
        y: 6,
        pinned: false,
      },
    ])

    getState().beginHistory()
    getState().moveNode('person_chizuru', 100, 120)
    getState().commitNodeDrag('person_chizuru', 100, 120)
    getState().commitHistory()

    expect(getState().layouts[0]).toMatchObject({ x: 100, y: 120, pinned: true })
    expect(getState().undo()).toBe(true)
    expect(getState().layouts[0]).toMatchObject({ x: 5, y: 6, pinned: false })
  })

  it('开始事务但没有修改时不产生撤销记录', () => {
    getState().beginHistory()
    getState().commitHistory()

    expect(getState().undo()).toBe(false)
  })

  it('批量删除多个人物与群体只占一条撤销记录', () => {
    const counts = getState().deleteItems({
      personIds: ['person_chizuru', 'person_yoichi'],
      groupIds: ['group_sakuraki'],
      relationIds: [],
    })

    expect(counts).toEqual({ persons: 2, groups: 1, relations: 0 })
    expect(getState().persons).toHaveLength(18)
    expect(getState().groups.some((group) => group.id === 'group_sakuraki')).toBe(false)

    expect(getState().undo()).toBe(true)
    expect(getState().persons).toHaveLength(20)
    expect(getState().groups.some((group) => group.id === 'group_sakuraki')).toBe(true)
    expect(findPerson('person_rie')?.groupIds).toEqual(['group_sakuraki'])
    expect(getState().undo()).toBe(false)
  })

  it('删除关系可以直接撤回，且不影响人物', () => {
    const relation = getState().createRelation({
      sourceId: 'person_chizuru',
      targetId: 'person_yoichi',
      type: '夫妻',
      directed: false,
      notes: '',
    })
    if (!relation.ok) throw new Error('fixture failed')

    getState().deleteRelation(relation.value.id)
    expect(getState().relations).toHaveLength(0)
    expect(getState().persons).toHaveLength(20)

    expect(getState().undo()).toBe(true)
    expect(getState().relations).toHaveLength(1)
    expect(getState().persons).toHaveLength(20)
  })
})

describe('撤销：重新布局', () => {
  it('用户主动重新布局可以撤回坐标', () => {
    const before = [
      {
        personId: 'person_chizuru',
        projectId: mockProject.id,
        x: 5,
        y: 6,
        pinned: true,
      },
    ]
    getState().applyLayouts(before)

    getState().beginHistory()
    getState().applyLayouts([
      {
        personId: 'person_chizuru',
        projectId: mockProject.id,
        x: 200,
        y: 300,
        pinned: true,
      },
    ])
    getState().commitHistory()

    expect(getState().layouts[0]).toMatchObject({ x: 200, y: 300 })
    expect(getState().undo()).toBe(true)
    expect(getState().layouts[0]).toMatchObject({ x: 5, y: 6 })
  })
})
