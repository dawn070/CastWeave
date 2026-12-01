/**
 * 阶段 0 统一测试数据。
 *
 * 依据任务书 §3.3：3 个群体、12+ 人物、家庭内关系、跨群体关系、
 * 有向与无向关系、同一对人物多条关系。
 *
 * 人物名与家族名取自用户提供的《你杀了谁》人物关系 PPT，
 * 但此处的关系端点与类型是为验证场景构造的（虚构），不代表原著设定。
 */

export type GroupType = 'family' | 'org' | 'other'

export interface Group {
  id: string
  name: string
  type: GroupType
  color: string
}

export interface Person {
  id: string
  name: string
  aliases: string[]
  groupIds: string[]
  description: string
}

export interface Relation {
  id: string
  sourceId: string
  targetId: string
  type: string
  directed: boolean
  notes: string
}

export const groups: Group[] = [
  { id: 'g_sakuraki', name: '樱木家', type: 'family', color: '#2563eb' },
  { id: 'g_kurihara', name: '栗原家', type: 'family', color: '#db2777' },
  { id: 'g_yamanouchi', name: '山之内家', type: 'family', color: '#059669' },
]

export const ungroupedColor = '#64748b'

export const persons: Person[] = [
  // 樱木家
  { id: 'p_chizuru', name: '樱木千鹤', aliases: ['千鹤'], groupIds: ['g_sakuraki'], description: '樱木家女主人。' },
  { id: 'p_yoichi', name: '樱木洋一', aliases: ['洋一'], groupIds: ['g_sakuraki'], description: '樱木家男主人，公司职员。' },
  { id: 'p_rie', name: '樱木理惠', aliases: ['理惠'], groupIds: ['g_sakuraki'], description: '长女，已订婚。' },
  { id: 'p_shizue', name: '樱木静枝', aliases: [], groupIds: ['g_sakuraki'], description: '洋一之母。' },
  // 栗原家
  { id: 'p_yumiko', name: '栗原由美子', aliases: ['由美子'], groupIds: ['g_kurihara'], description: '栗原家女主人。' },
  { id: 'p_masanao', name: '栗原正则', aliases: ['正则'], groupIds: ['g_kurihara'], description: '栗原家男主人。' },
  { id: 'p_tomoka', name: '栗原朋香', aliases: ['朋香'], groupIds: ['g_kurihara'], description: '长女。' },
  { id: 'p_masaya', name: '栗原雅也', aliases: ['雅也'], groupIds: ['g_kurihara'], description: '长子。' },
  // 山之内家
  { id: 'p_katsurako', name: '山之内桂子', aliases: ['桂子'], groupIds: ['g_yamanouchi'], description: '山之内家女主人。' },
  { id: 'p_shunsaku', name: '山之内俊策', aliases: ['俊策'], groupIds: ['g_yamanouchi'], description: '山之内家男主人。' },
  { id: 'p_nanami', name: '山之内七海', aliases: ['七海'], groupIds: ['g_yamanouchi'], description: '长女。' },
  { id: 'p_kaito', name: '山之内海斗', aliases: ['海斗'], groupIds: ['g_yamanouchi'], description: '长子。' },
  // 不属于任何群体（验证无群体人物）
  { id: 'p_tokiko', name: '金森登纪子', aliases: ['登纪子'], groupIds: [], description: '帮佣，不属于任何家族。' },
  { id: 'p_kaga', name: '加贺恭一郎', aliases: ['加贺'], groupIds: [], description: '调查案件的刑警。' },
]

export const relations: Relation[] = [
  // —— 樱木家内部
  { id: 'r_01', sourceId: 'p_chizuru', targetId: 'p_yoichi', type: '夫妻', directed: false, notes: '' },
  { id: 'r_02', sourceId: 'p_chizuru', targetId: 'p_rie', type: '母女', directed: true, notes: '' },
  { id: 'r_03', sourceId: 'p_yoichi', targetId: 'p_rie', type: '父女', directed: true, notes: '' },
  { id: 'r_04', sourceId: 'p_shizue', targetId: 'p_rie', type: '祖孙', directed: true, notes: '' },
  { id: 'r_05', sourceId: 'p_shizue', targetId: 'p_chizuru', type: '婆媳', directed: false, notes: '' },
  // —— 栗原家内部
  { id: 'r_06', sourceId: 'p_yumiko', targetId: 'p_masanao', type: '夫妻', directed: false, notes: '' },
  { id: 'r_07', sourceId: 'p_yumiko', targetId: 'p_tomoka', type: '母女', directed: true, notes: '' },
  { id: 'r_08', sourceId: 'p_masanao', targetId: 'p_tomoka', type: '父女', directed: true, notes: '' },
  { id: 'r_09', sourceId: 'p_tomoka', targetId: 'p_masaya', type: '兄妹', directed: false, notes: '' },
  { id: 'r_10', sourceId: 'p_yumiko', targetId: 'p_masaya', type: '母子', directed: true, notes: '' },
  // —— 山之内家内部
  { id: 'r_11', sourceId: 'p_katsurako', targetId: 'p_shunsaku', type: '夫妻', directed: false, notes: '' },
  { id: 'r_12', sourceId: 'p_shunsaku', targetId: 'p_kaito', type: '父子', directed: true, notes: '' },
  { id: 'r_13', sourceId: 'p_katsurako', targetId: 'p_nanami', type: '母女', directed: true, notes: '' },
  { id: 'r_14', sourceId: 'p_kaito', targetId: 'p_nanami', type: '姐弟', directed: false, notes: '' },
  // —— 跨群体关系（含同一对人物多条关系）
  { id: 'r_15', sourceId: 'p_rie', targetId: 'p_masanao', type: '订婚夫妻', directed: false, notes: '跨群体' },
  { id: 'r_16', sourceId: 'p_yoichi', targetId: 'p_masanao', type: '同事', directed: false, notes: '跨群体' },
  { id: 'r_17', sourceId: 'p_yoichi', targetId: 'p_masanao', type: '朋友', directed: false, notes: '与 r_16 同一对人物' },
  { id: 'r_18', sourceId: 'p_shunsaku', targetId: 'p_kaga', type: '上下级', directed: true, notes: '跨群体' },
  { id: 'r_19', sourceId: 'p_chizuru', targetId: 'p_tokiko', type: '雇佣', directed: false, notes: '跨群体，指向无群体人物' },
  { id: 'r_20', sourceId: 'p_tokiko', targetId: 'p_kaga', type: '旧识', directed: false, notes: '无群体人物之间' },
  { id: 'r_21', sourceId: 'p_kaga', targetId: 'p_masanao', type: '敌对', directed: true, notes: '跨群体' },
]

/** 场景 8：新增人物 + 一条跨群体关系 */
export const addedPerson: Person = {
  id: 'p_konno',
  name: '绀野真穗',
  aliases: ['真穗'],
  groupIds: [],
  description: '新增验证人物，不属于任何群体。',
}

export const addedRelation: Relation = {
  id: 'r_added',
  sourceId: 'p_konno',
  targetId: 'p_rie',
  type: '同学',
  directed: false,
  notes: '新增的跨群体关系',
}

export function groupColor(person: Person): string {
  const g = groups.find((group) => person.groupIds.includes(group.id))
  return g?.color ?? ungroupedColor
}

export function personById(id: string): Person | undefined {
  return persons.find((person) => person.id === id) ?? (id === addedPerson.id ? addedPerson : undefined)
}

/** 同一对人物之间的多条关系，用于平行边偏移。 */
export function parallelIndex(relationList: Relation[]): Map<string, { index: number; total: number }> {
  const buckets = new Map<string, Relation[]>()
  for (const r of relationList) {
    const key = [r.sourceId, r.targetId].sort().join('|')
    const list = buckets.get(key) ?? []
    list.push(r)
    buckets.set(key, list)
  }
  const result = new Map<string, { index: number; total: number }>()
  for (const list of buckets.values()) {
    list.forEach((r, index) => result.set(r.id, { index, total: list.length }))
  }
  return result
}

export const scenarioChecklist = [
  '3 个群体 + 2 个无群体人物',
  '家庭内部关系',
  '跨群体关系',
  '有向 / 无向关系',
  '同一对人物多条关系（洋一 ↔ 正则）',
  '新增人物 + 跨群体关系',
]
