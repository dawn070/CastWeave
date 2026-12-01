import type { GroupDraft, PersonDraft } from '@/lib/drafts'
import { MAX_RELATION_TYPE_LENGTH, relationSignature, type RelationDraft } from '@/lib/relations'
import type { Group, Person, Relation } from '@/types/models'

/**
 * 基础数据校验：阶段 2 的人物/群体规则 + 阶段 3 的关系规则。
 * 返回字段错误，空对象表示通过；不做任何自动修复，修复在 normalize*Draft 里完成。
 */

export interface PersonDraftErrors {
  name?: string
  aliases?: string
}

export interface GroupDraftErrors {
  name?: string
}

export interface RelationDraftErrors {
  sourceId?: string
  targetId?: string
  type?: string
}

const normalizeName = (value: string) => value.trim().toLowerCase()

export function validatePersonDraft(
  draft: PersonDraft,
  persons: Person[],
  currentPersonId?: string,
): PersonDraftErrors {
  const errors: PersonDraftErrors = {}
  const others = persons.filter((person) => person.id !== currentPersonId)
  const name = normalizeName(draft.name)

  if (!name) {
    errors.name = '请输入人物姓名'
  } else if (others.some((person) => normalizeName(person.name) === name)) {
    errors.name = '已存在同名人物'
  } else if (
    others.some((person) => person.aliases.some((alias) => normalizeName(alias) === name))
  ) {
    errors.name = '该名称已被其他人物用作别名'
  }

  const seen = new Set<string>()
  for (const raw of draft.aliases) {
    const alias = normalizeName(raw)
    if (!alias) continue
    if (alias === name) {
      errors.aliases = '别名不能与姓名相同'
      break
    }
    if (seen.has(alias)) {
      errors.aliases = `别名「${raw.trim()}」重复`
      break
    }
    seen.add(alias)

    const conflict = others.find(
      (person) =>
        normalizeName(person.name) === alias ||
        person.aliases.some((item) => normalizeName(item) === alias),
    )
    if (conflict) {
      errors.aliases = `别名「${raw.trim()}」已被「${conflict.name}」使用`
      break
    }
  }

  return errors
}

export function validateGroupDraft(
  draft: GroupDraft,
  groups: Group[],
  currentGroupId?: string,
): GroupDraftErrors {
  const errors: GroupDraftErrors = {}
  const name = normalizeName(draft.name)

  if (!name) {
    errors.name = '请输入群体名称'
  } else if (
    groups.some((group) => group.id !== currentGroupId && normalizeName(group.name) === name)
  ) {
    errors.name = '已存在同名群体'
  }

  return errors
}

export function hasErrors(
  errors: PersonDraftErrors | GroupDraftErrors | RelationDraftErrors,
): boolean {
  return Object.keys(errors).length > 0
}

export function validateRelationDraft(
  draft: RelationDraft,
  persons: Person[],
  relations: Relation[],
  currentRelationId?: string,
): RelationDraftErrors {
  const errors: RelationDraftErrors = {}
  const sourceExists = persons.some((person) => person.id === draft.sourceId)
  const targetExists = persons.some((person) => person.id === draft.targetId)

  if (!sourceExists) errors.sourceId = '请选择起点人物'
  if (!targetExists) errors.targetId = '请选择终点人物'
  if (sourceExists && targetExists && draft.sourceId === draft.targetId) {
    errors.targetId = '不能与同一个人建立关系'
  }

  const type = draft.type.trim()
  if (!type) {
    errors.type = '请选择或输入关系类型'
  } else if (type.length > MAX_RELATION_TYPE_LENGTH) {
    errors.type = `关系类型不超过 ${MAX_RELATION_TYPE_LENGTH} 个字符`
  } else if (!errors.sourceId && !errors.targetId) {
    const signature = relationSignature({ ...draft, type })
    const duplicate = relations.some(
      (relation) => relation.id !== currentRelationId && relationSignature(relation) === signature,
    )
    if (duplicate) errors.type = '这两人之间已有相同关系'
  }

  return errors
}
