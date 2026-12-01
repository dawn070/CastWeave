import type { Gender, Group, GroupType, Person } from '@/types/models'

/**
 * 编辑草稿：右栏内联表单只在保存时写回数据仓库，
 * 因此草稿与实体分离，便于判断「是否有未保存修改」。
 */

export interface PersonDraft {
  name: string
  /** null = 未填写（关系过滤时视为未知） */
  gender: Gender | null
  aliases: string[]
  /** 顺序即优先级，第一个是主群体 */
  groupIds: string[]
  description: string
  notes: string
}

export interface GroupDraft {
  name: string
  type: GroupType
  color: string
}

export function personToDraft(person: Person): PersonDraft {
  return {
    name: person.name,
    gender: person.gender ?? null,
    aliases: [...person.aliases],
    groupIds: [...person.groupIds],
    description: person.description,
    notes: person.notes,
  }
}

export function groupToDraft(group: Group): GroupDraft {
  return { name: group.name, type: group.type, color: group.color }
}

export function equalPersonDraft(a: PersonDraft, b: PersonDraft): boolean {
  return (
    a.name === b.name &&
    a.gender === b.gender &&
    a.description === b.description &&
    a.notes === b.notes &&
    sameList(a.aliases, b.aliases) &&
    sameList(a.groupIds, b.groupIds)
  )
}

export function equalGroupDraft(a: GroupDraft, b: GroupDraft): boolean {
  return a.name === b.name && a.type === b.type && a.color === b.color
}

/** 保存前统一清洗：姓名与别名去首尾空格、去空项、去重（忽略大小写），别名不得等于姓名 */
export function normalizePersonDraft(draft: PersonDraft): PersonDraft {
  const name = draft.name.trim()
  const seen = new Set<string>()
  const aliases: string[] = []
  for (const raw of draft.aliases) {
    const alias = raw.trim()
    if (!alias) continue
    const key = alias.toLowerCase()
    if (key === name.toLowerCase() || seen.has(key)) continue
    seen.add(key)
    aliases.push(alias)
  }
  return {
    name,
    gender: draft.gender,
    aliases,
    groupIds: [...draft.groupIds],
    description: draft.description.trim(),
    notes: draft.notes.trim(),
  }
}

export function normalizeGroupDraft(draft: GroupDraft): GroupDraft {
  return { ...draft, name: draft.name.trim() }
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}
