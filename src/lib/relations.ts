import type { Gender, Relation } from '@/types/models'

/**
 * 关系预设与关系相关的纯函数。
 *
 * 关系类型存字符串标签（预设标签或自定义文本），不引入独立的类型实体；
 * 方向语义统一为「有向：source → target；无向：双方对等」。
 */

export type RelationCategory = 'family' | 'social' | 'marriage' | 'other'

export interface RelationCategoryInfo {
  id: RelationCategory
  label: string
}

export interface RelationPreset {
  label: string
  category: RelationCategory
  /** 选择该预设时默认的方向；用户仍可手动切换 */
  directed: boolean
}

export interface RelationDraft {
  sourceId: string
  targetId: string
  type: string
  directed: boolean
  notes: string
}

export const RELATION_CATEGORIES: RelationCategoryInfo[] = [
  { id: 'family', label: '家庭' },
  { id: 'social', label: '社会' },
  { id: 'marriage', label: '婚姻' },
  { id: 'other', label: '其他' },
]

export const RELATION_PRESETS: RelationPreset[] = [
  { label: '夫妻', category: 'family', directed: false },
  { label: '父子', category: 'family', directed: true },
  { label: '母子', category: 'family', directed: true },
  { label: '父女', category: 'family', directed: true },
  { label: '母女', category: 'family', directed: true },
  { label: '兄弟', category: 'family', directed: false },
  { label: '姐妹', category: 'family', directed: false },
  { label: '祖孙', category: 'family', directed: true },
  { label: '叔侄', category: 'family', directed: true },
  { label: '同事', category: 'social', directed: false },
  { label: '同学', category: 'social', directed: false },
  { label: '朋友', category: 'social', directed: false },
  { label: '上下级', category: 'social', directed: true },
  { label: '订婚', category: 'marriage', directed: false },
  { label: '前任', category: 'marriage', directed: false },
  { label: '离异', category: 'marriage', directed: false },
  { label: '雇佣', category: 'other', directed: true },
  { label: '师生', category: 'other', directed: true },
  { label: '敌对', category: 'other', directed: false },
]

/** 自定义类型长度上限，避免边标签无限长 */
export const MAX_RELATION_TYPE_LENGTH = 24

export function presetForType(type: string): RelationPreset | undefined {
  return RELATION_PRESETS.find((preset) => preset.label === type)
}

export function isPresetType(type: string): boolean {
  return presetForType(type) !== undefined
}

export function normalizeRelationDraft(draft: RelationDraft): RelationDraft {
  return { ...draft, type: draft.type.trim(), notes: draft.notes.trim() }
}

export type RelationDirection = 'outgoing' | 'incoming' | 'undirected'

export interface PersonRelation {
  relation: Relation
  otherPersonId: string
  direction: RelationDirection
}

/** 某个人的全部关联关系；方向以「此人」为基准 */
export function relationsForPerson(relations: Relation[], personId: string): PersonRelation[] {
  return relations.flatMap((relation): PersonRelation[] => {
    if (relation.sourceId === personId) {
      return [
        {
          relation,
          otherPersonId: relation.targetId,
          direction: relation.directed ? 'outgoing' : 'undirected',
        },
      ]
    }
    if (relation.targetId === personId) {
      return [
        {
          relation,
          otherPersonId: relation.sourceId,
          direction: relation.directed ? 'incoming' : 'undirected',
        },
      ]
    }
    return []
  })
}

/**
 * 判断关系是否完全重复。无向关系忽略双方顺序，
 * 因此「A—夫妻—B」与「B—夫妻—A」视为同一条。
 */
export function relationSignature(
  relation: Pick<Relation, 'sourceId' | 'targetId' | 'type' | 'directed'>,
): string {
  const type = relation.type.trim().toLowerCase()
  if (relation.directed) {
    return `directed|${relation.sourceId}|${relation.targetId}|${type}`
  }
  const [first, second] = [relation.sourceId, relation.targetId].sort()
  return `undirected|${first}|${second}|${type}`
}

/**
 * 按性别判断某类预设关系是否不可能成立。
 *
 * 只有两端性别都已知时才判断；任何一端未知都返回 null（不过滤），
 * 因为「暂时不知道性别」不应该限制录入。
 *
 * 夫妻 / 订婚按一男一女；父母子女与兄弟姐妹按各自的方向与性别。
 * 祖孙、叔侄、同事等没有足够信息判断，保持可选。
 */
const GENDER_RULES: Record<string, (source: Gender, target: Gender) => boolean> = {
  夫妻: (source, target) => source === target,
  订婚: (source, target) => source === target,
  父女: (source, target) => !(source === 'male' && target === 'female'),
  父子: (source, target) => !(source === 'male' && target === 'male'),
  母女: (source, target) => !(source === 'female' && target === 'female'),
  母子: (source, target) => !(source === 'female' && target === 'male'),
  兄弟: (source, target) => !(source === 'male' && target === 'male'),
  姐妹: (source, target) => !(source === 'female' && target === 'female'),
}

const GENDER_REASONS: Record<string, string> = {
  夫妻: '夫妻关系需要一男一女',
  订婚: '订婚需要一男一女',
  父女: '父女关系要求起点为男性、终点为女性',
  父子: '父子关系要求两端都是男性',
  母女: '母女关系要求两端都是女性',
  母子: '母子关系要求起点为女性、终点为男性',
  兄弟: '兄弟关系要求两端都是男性',
  姐妹: '姐妹关系要求两端都是女性',
}

/** 该关系类型与两端性别冲突时返回原因，否则返回 null */
export function genderConflictReason(
  type: string,
  source?: Gender | null,
  target?: Gender | null,
): string | null {
  if (!source || !target) return null
  const normalized = type.trim()
  const rule = GENDER_RULES[normalized]
  if (!rule || !rule(source, target)) return null
  return GENDER_REASONS[normalized] ?? '与两端已填写的性别不一致'
}

/**
 * 同一对人物之间的多条关系需要错开，否则边与标签会重叠。
 * 按「无序人物对」分组，返回值是每条边的垂直偏移（像素）。
 */
export function edgeOffsets(relations: Relation[], spacing = 56): Map<string, number> {
  const groups = new Map<string, Relation[]>()
  for (const relation of relations) {
    const key = [relation.sourceId, relation.targetId].sort().join('|')
    const list = groups.get(key)
    if (list) list.push(relation)
    else groups.set(key, [relation])
  }

  const offsets = new Map<string, number>()
  for (const list of groups.values()) {
    list.forEach((relation, index) => {
      offsets.set(relation.id, (index - (list.length - 1) / 2) * spacing)
    })
  }
  return offsets
}
