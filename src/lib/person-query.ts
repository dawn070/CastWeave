import type { Person } from '@/types/models'

/** 搜索只匹配姓名与别名，忽略大小写与首尾空格 */
export function matchesPerson(person: Person, query: string): boolean {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return true
  return (
    person.name.toLowerCase().includes(keyword) ||
    person.aliases.some((alias) => alias.toLowerCase().includes(keyword))
  )
}

export function filterPersons(persons: Person[], query: string): Person[] {
  return persons.filter((person) => matchesPerson(person, query))
}

/** 左栏「已分组 / 未分组」分段，判据是 groupIds 是否为空（不引入伪群体） */
export function partitionPersons(persons: Person[]): { grouped: Person[]; ungrouped: Person[] } {
  return {
    grouped: persons.filter((person) => person.groupIds.length > 0),
    ungrouped: persons.filter((person) => person.groupIds.length === 0),
  }
}
