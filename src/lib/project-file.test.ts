import { describe, expect, it } from 'vitest'

import {
  CURRENT_SCHEMA_VERSION,
  runMigrations,
  serializeProjectFile,
  toProjectFile,
  validateProjectFile,
  type CastWeaveProject,
} from '@/lib/project-file'

function sample(): CastWeaveProject {
  return {
    project: {
      id: 'project_001',
      name: '测试项目',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    groups: [
      { id: 'group_a', projectId: 'project_001', name: '甲家', type: 'family', color: '#2563eb' },
    ],
    persons: [
      {
        id: 'person_a',
        projectId: 'project_001',
        name: '甲',
        aliases: ['阿甲'],
        groupIds: ['group_a'],
        description: '描述',
        notes: '',
      },
      {
        id: 'person_b',
        projectId: 'project_001',
        name: '乙',
        aliases: [],
        groupIds: [],
        description: '',
        notes: '备注',
      },
    ],
    relations: [
      {
        id: 'relation_1',
        projectId: 'project_001',
        sourceId: 'person_a',
        targetId: 'person_b',
        type: '朋友',
        directed: false,
        notes: '',
      },
    ],
    layouts: [
      { personId: 'person_a', projectId: 'project_001', x: 10, y: 20, pinned: true },
      { personId: 'person_b', projectId: 'project_001', x: 220, y: 20, pinned: false },
    ],
    viewState: { viewport: { x: -12, y: 6, zoom: 0.8 }, collapsedGroupIds: ['group_a'] },
  }
}

function parseMutated(mutate: (file: Record<string, unknown>) => void) {
  const file = JSON.parse(serializeProjectFile(sample())) as Record<string, unknown>
  mutate(file)
  return validateProjectFile(file)
}

describe('项目文件序列化', () => {
  it('导出再导入后业务数据完全一致', () => {
    const result = validateProjectFile(JSON.parse(serializeProjectFile(sample())))

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toEqual(sample())
  })

  it('导出时写入当前版本与导出时间', () => {
    const file = toProjectFile(sample(), new Date('2026-11-29T08:00:00.000Z'))

    expect(file.schemaVersion).toBe(CURRENT_SCHEMA_VERSION)
    expect(file.exportedAt).toBe('2026-11-29T08:00:00.000Z')
    expect(file.project.schemaVersion).toBe(CURRENT_SCHEMA_VERSION)
  })
})

describe('导入校验', () => {
  it('拒绝非法 JSON', () => {
    const result = validateProjectFile(undefined)

    expect(result).toEqual({ ok: false, errors: ['文件内容必须是一个 JSON 对象'] })
  })

  it('拒绝高于当前支持的版本', () => {
    const result = parseMutated((file) => {
      file.schemaVersion = CURRENT_SCHEMA_VERSION + 1
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors[0]).toContain('高于当前支持的版本')
  })

  it('缺少 project 时给出明确错误', () => {
    const result = parseMutated((file) => {
      delete file.project
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toContain('缺少 project 对象')
  })

  it('拒绝重复的人物 ID', () => {
    const result = parseMutated((file) => {
      const persons = file.persons as Array<Record<string, unknown>>
      persons[1]!.id = 'person_a'
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join('\n')).toContain('id「person_a」重复')
  })

  it('拒绝引用不存在的群体', () => {
    const result = parseMutated((file) => {
      const persons = file.persons as Array<Record<string, unknown>>
      persons[1]!.groupIds = ['group_missing']
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join('\n')).toContain('不存在的群体「group_missing」')
  })

  it('拒绝引用不存在的人物作为关系终点', () => {
    const result = parseMutated((file) => {
      const relations = file.relations as Array<Record<string, unknown>>
      relations[0]!.targetId = 'person_missing'
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join('\n')).toContain('终点「person_missing」不存在')
  })

  it('拒绝自连关系', () => {
    const result = parseMutated((file) => {
      const relations = file.relations as Array<Record<string, unknown>>
      relations[0]!.targetId = 'person_a'
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join('\n')).toContain('不能连接同一个人物')
  })

  it('拒绝非数字坐标与重复坐标', () => {
    const result = parseMutated((file) => {
      const layouts = file.layouts as Array<Record<string, unknown>>
      layouts[0]!.x = '10'
      layouts[1]!.personId = 'person_a'
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    const joined = result.errors.join('\n')
    expect(joined).toContain('x / y 必须是有限数字')
    expect(joined).toContain('有多条坐标记录')
  })

  it('拒绝无效的群体类型与颜色', () => {
    const result = parseMutated((file) => {
      const groups = file.groups as Array<Record<string, unknown>>
      groups[0]!.type = 'clan'
      groups[0]!.color = 'blue'
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    const joined = result.errors.join('\n')
    expect(joined).toContain('不是有效类型')
    expect(joined).toContain('#rrggbb')
  })

  it('读取可选的人物性别，非法值给出明确错误', () => {
    const result = parseMutated((file) => {
      const persons = file.persons as Array<Record<string, unknown>>
      persons[0]!.gender = 'male'
      persons[1]!.gender = 'female'
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.persons[0]?.gender).toBe('male')
    expect(result.value.persons[1]?.gender).toBe('female')

    const invalid = parseMutated((file) => {
      const persons = file.persons as Array<Record<string, unknown>>
      persons[0]!.gender = 'M'
    })
    expect(invalid.ok).toBe(false)
    if (invalid.ok) return
    expect(invalid.errors.join('\n')).toContain('gender 必须是 "male" 或 "female"')
  })

  it('v1 文件可以读取，缺少性别时按未知处理', () => {
    const file = JSON.parse(serializeProjectFile(sample())) as Record<string, unknown>
    file.schemaVersion = 1
    ;(file.project as Record<string, unknown>).schemaVersion = 1

    const result = validateProjectFile(file)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.project.schemaVersion).toBe(CURRENT_SCHEMA_VERSION)
    expect(result.value.persons.every((person) => person.gender === undefined)).toBe(true)
  })

  it('展示状态损坏时只丢弃该部分，不阻断导入', () => {
    const result = parseMutated((file) => {
      file.viewState = { viewport: { x: 0, y: 0, zoom: 0 }, collapsedGroupIds: ['group_a'] }
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.viewState.viewport).toBeNull()
    expect(result.value.viewState.collapsedGroupIds).toEqual(['group_a'])
  })
})

describe('版本迁移', () => {
  it('按版本连续执行迁移链', () => {
    const chain = {
      1: (file: Record<string, unknown>) => ({ ...file, step: 2 }),
      2: (file: Record<string, unknown>) => ({ ...file, step: 3 }),
    }

    expect(runMigrations({ step: 1 }, 1, 3, chain)).toEqual({ step: 3 })
  })

  it('迁移链缺环时明确报错', () => {
    const chain = { 1: (file: Record<string, unknown>) => file }

    expect(() => runMigrations({}, 1, 3, chain)).toThrow('缺少 2 → 3 的数据迁移函数')
  })
})
