import { describe, expect, it } from 'vitest'

import { filterPersons, matchesPerson, partitionPersons } from '@/lib/person-query'
import type { Person } from '@/types/models'

const makePerson = (overrides: Partial<Person> & Pick<Person, 'id' | 'name'>): Person => ({
  projectId: 'project_test',
  aliases: [],
  groupIds: [],
  description: '',
  notes: '',
  ...overrides,
})

const persons: Person[] = [
  makePerson({ id: 'p1', name: '樱木千鹤', aliases: ['千鹤'], groupIds: ['g1'] }),
  makePerson({ id: 'p2', name: 'Kaga', aliases: ['加贺'] }),
  makePerson({ id: 'p3', name: '桧川真穗', aliases: ['久纳真穗', '真穗'], groupIds: ['g1', 'g2'] }),
]

describe('matchesPerson', () => {
  it('空查询匹配所有人', () => {
    expect(matchesPerson(persons[0], '   ')).toBe(true)
  })

  it('匹配完整姓名、部分姓名与别名', () => {
    expect(matchesPerson(persons[0], '千鹤')).toBe(true)
    expect(matchesPerson(persons[0], '樱木')).toBe(true)
    expect(matchesPerson(persons[2], '久纳')).toBe(true)
  })

  it('忽略大小写', () => {
    expect(matchesPerson(persons[1], 'kaga')).toBe(true)
  })

  it('不匹配无关关键字', () => {
    expect(matchesPerson(persons[0], '加贺')).toBe(false)
  })
})

describe('filterPersons', () => {
  it('按别名过滤并保留原始顺序', () => {
    expect(filterPersons(persons, '真穗').map((person) => person.id)).toEqual(['p3'])
    expect(filterPersons(persons, 'g').map((person) => person.id)).toEqual(['p2'])
  })
})

describe('partitionPersons', () => {
  it('按 groupIds 是否为空拆成已分组与未分组', () => {
    const { grouped, ungrouped } = partitionPersons(persons)
    expect(grouped.map((person) => person.id)).toEqual(['p1', 'p3'])
    expect(ungrouped.map((person) => person.id)).toEqual(['p2'])
  })
})
