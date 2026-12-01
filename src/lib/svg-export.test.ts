import { describe, expect, it } from 'vitest'

import { buildGraphSvg, fitText, type GraphExportInput } from '@/lib/svg-export'
import type { Group, NodeLayout, Person, Project, Relation } from '@/types/models'

const project: Project = {
  id: 'project_p',
  name: '测试<项目>',
  schemaVersion: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
}

const group: Group = {
  id: 'group_a',
  projectId: project.id,
  name: '甲家',
  type: 'family',
  color: '#2563eb',
}

const persons: Person[] = [
  {
    id: 'person_a',
    projectId: project.id,
    name: '甲',
    aliases: [],
    groupIds: [group.id],
    description: '',
    notes: '',
  },
  {
    id: 'person_b',
    projectId: project.id,
    name: '乙',
    aliases: [],
    groupIds: [group.id],
    description: '',
    notes: '',
  },
  {
    id: 'person_c',
    projectId: project.id,
    name: '丙',
    aliases: [],
    groupIds: [],
    description: '',
    notes: '',
  },
]

const layouts: NodeLayout[] = [
  { personId: 'person_a', projectId: project.id, x: 0, y: 0, pinned: false },
  { personId: 'person_b', projectId: project.id, x: 200, y: 0, pinned: false },
  { personId: 'person_c', projectId: project.id, x: 200, y: 200, pinned: false },
]

const relations: Relation[] = [
  {
    id: 'relation_friend',
    projectId: project.id,
    sourceId: 'person_a',
    targetId: 'person_b',
    type: '朋友',
    directed: false,
    notes: '',
  },
  {
    id: 'relation_colleague',
    projectId: project.id,
    sourceId: 'person_b',
    targetId: 'person_c',
    type: '同事',
    directed: true,
    notes: '',
  },
]

function input(overrides: Partial<GraphExportInput> = {}): GraphExportInput {
  return { project, groups: [group], persons, relations, layouts, ...overrides }
}

describe('SVG 导出', () => {
  it('包含人物、群体、关系与标签，尺寸覆盖全部内容', () => {
    const { svg, width, height } = buildGraphSvg(input())

    expect(svg.startsWith('<svg')).toBe(true)
    for (const text of ['甲家', '甲', '乙', '丙', '朋友', '同事']) {
      expect(svg).toContain(text)
    }
    expect(width).toBeGreaterThan(0)
    expect(height).toBeGreaterThan(0)
    expect(svg).toContain(`viewBox="0 0 ${width} ${height}"`)
  })

  it('每条关系一条路径，有向关系带箭头、无向不带', () => {
    const { svg } = buildGraphSvg(input())

    expect(svg.match(/fill="none"/g)).toHaveLength(relations.length)
    expect(svg.match(/marker-end="url\(#nm-arrow-cross\)"/g)).toHaveLength(1)
    expect(svg.match(/marker-end="url\(#nm-arrow\)"/g) ?? []).toHaveLength(0)
  })

  it('转义姓名与项目名中的 XML 特殊字符', () => {
    const special: Person = { ...persons[0]!, name: '甲<乙&丙' }
    const { svg } = buildGraphSvg(input({ persons: [special, ...persons.slice(1)] }))

    expect(svg).toContain('甲&lt;乙&amp;丙')
    expect(svg).toContain('测试&lt;项目&gt;')
    expect(svg).not.toContain('甲<乙')
  })

  it('深色配色使用深色背景、深色卡片与系统色深色变体', () => {
    const { svg } = buildGraphSvg(input(), { theme: 'dark' })

    expect(svg).toContain('fill="#08080a"')
    expect(svg).toContain('fill="#1c1c1e"')
    // 旧色 #2563eb 在深色主题下映射到系统蓝的亮一档
    expect(svg).toContain('#0a84ff')
    expect(svg).not.toContain('#2563eb')
    expect(svg).toContain('stroke="#5c5c64"')
  })

  it('提供字体数据时内嵌 @font-face，保证导出字形与界面一致', () => {
    const { svg } = buildGraphSvg(input(), {
      fontDataUrl: 'data:font/woff2;base64,AAAA',
    })

    expect(svg).toContain("font-family:'CastWeave Inter'")
    expect(svg).toContain('data:font/woff2;base64,AAAA')
    expect(svg).toContain("'CastWeave Inter'")
  })

  it('不包含折叠卡片等编辑态内容，始终画出完整图谱', () => {
    const { svg } = buildGraphSvg(input())

    for (const text of ['甲', '乙', '丙']) expect(svg).toContain(`>${text}</text>`)
    expect(svg).not.toContain('已折叠')
    expect(svg).not.toContain('点击展开')
  })

  it('人物性别以彩色 ♂ / ♀ 显示，未填写时不显示', () => {
    const gendered: Person[] = [
      { ...persons[0]!, gender: 'male' },
      { ...persons[1]!, gender: 'female' },
      persons[2]!,
    ]
    const { svg } = buildGraphSvg(input({ persons: gendered }))

    expect(svg).toContain('♂')
    expect(svg).toContain('♀')
    expect(svg).toContain('fill="#0a84ff"')
    expect(svg).toContain('fill="#ff2d55"')
  })

  it('缺少坐标时拒绝导出并说明原因', () => {
    expect(() => buildGraphSvg(input({ layouts: layouts.slice(0, 2) }))).toThrow('没有坐标')
  })
})

describe('文本截断', () => {
  it('短文本原样返回', () => {
    expect(fitText('甲', 120, 14)).toBe('甲')
  })

  it('超长文本加省略号且不超宽', () => {
    const original = '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十'
    const fitted = fitText(original, 120, 14)

    expect(fitted.endsWith('…')).toBe(true)
    expect(fitted.length).toBeLessThan(original.length)
    // 中文按整字宽，15 字左右就该停下
    expect(fitted.replace('…', '').length).toBeLessThanOrEqual(9)
  })
})
