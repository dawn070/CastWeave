import type { Group, Person, Relation } from '@/types/models'

/**
 * 阶段 4 验收用固定数据：30 个人物 / 5 个群体 / 40 条关系。
 *
 * 只用于测试与布局度量，不进入产品数据（任务书质量要求 §9.7：
 * 不允许把测试数据当作正式业务数据）。关系包含：
 * 组内家庭关系、同一对人物的多条关系、相邻群体跨群体关系、跨群体长边、未分组人物。
 */

const PROJECT_ID = 'project_fixture'
const GROUP_NAMES = ['甲家', '乙家', '丙家', '丁家', '戊家']
const GROUP_COLORS = ['#2563eb', '#db2777', '#ea580c', '#059669', '#7c3aed']
const GROUP_SIZES = [6, 5, 5, 5, 5]

export const fixtureGroups: Group[] = GROUP_NAMES.map((name, index) => ({
  id: `group_g${index + 1}`,
  projectId: PROJECT_ID,
  name,
  type: 'family',
  color: GROUP_COLORS[index],
}))

const memberIds = (groupIndex: number): string[] =>
  Array.from(
    { length: GROUP_SIZES[groupIndex] },
    (_, index) => `person_g${groupIndex + 1}_${index + 1}`,
  )

export const fixturePersons: Person[] = [
  ...fixtureGroups.flatMap((group, groupIndex) =>
    memberIds(groupIndex).map((id, index) => ({
      id,
      projectId: PROJECT_ID,
      name: `${group.name}成员${index + 1}`,
      aliases: [],
      groupIds: [group.id],
      description: '',
      notes: '',
    })),
  ),
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `person_ungrouped_${index + 1}`,
    projectId: PROJECT_ID,
    name: `未分组人物${index + 1}`,
    aliases: [],
    groupIds: [],
    description: '',
    notes: '',
  })),
]

const relations: Relation[] = []
const add = (sourceId: string, targetId: string, type: string, directed = false) => {
  relations.push({
    id: `relation_f${relations.length + 1}`,
    projectId: PROJECT_ID,
    sourceId,
    targetId,
    type,
    directed,
    notes: '',
  })
}

// 1) 每个群体内部的链式关系：5 + 4 + 4 + 4 + 4 = 21 条
fixtureGroups.forEach((_, groupIndex) => {
  const ids = memberIds(groupIndex)
  for (let index = 0; index + 1 < ids.length; index++) {
    add(ids[index], ids[index + 1], index % 2 === 0 ? '夫妻' : '父子', index % 2 === 1)
  }
})

// 2) 每个群体第一对人物再加一条不同类型的关系 → 平行边（5 条，累计 26）
fixtureGroups.forEach((_, groupIndex) => {
  const ids = memberIds(groupIndex)
  add(ids[0], ids[1], '同事')
})

// 3) 相邻群体之间的跨群体关系（8 条，累计 34）
for (let groupIndex = 0; groupIndex + 1 < fixtureGroups.length; groupIndex++) {
  const current = memberIds(groupIndex)
  const next = memberIds(groupIndex + 1)
  add(current[0], next[0], '同事')
  add(current[current.length - 1], next[next.length - 1], '朋友')
}

// 4) 跨群体长边与未分组人物（6 条，累计 40）
add(memberIds(0)[2], memberIds(4)[2], '敌对')
add(memberIds(3)[1], memberIds(0)[4], '前任')
add('person_ungrouped_1', 'person_ungrouped_2', '朋友')
add('person_ungrouped_1', memberIds(0)[3], '同事')
add('person_ungrouped_2', memberIds(2)[1], '雇佣', true)
add('person_ungrouped_3', memberIds(1)[2], '师生', true)

export const fixtureRelations: Relation[] = relations
