import type { Group, Person, Project, Relation } from '@/types/models'

/**
 * 阶段 1 展示用 mock 数据（任务书 Q6：本阶段用 mock 数据验收）。
 *
 * 家族名与人物名取自用户提供的《你杀了谁》人物关系 PPT；
 * 2026-11-26 按用户两次更正调整了群体归属、真名与人物关系：
 * - 山之内静枝、鹫尾春娜、鹫尾英辅属于山之内家；静枝是春娜的姑姑；
 * - 「栗原雅也」实为的场雅也，属樱木家，是樱木理惠的未婚夫；
 * - 「山之内均」实为小坂均，属小坂家；小坂均（父）、七海（母）、海斗（长子）；
 * - 桧川大志是凶手，桧川真穗是其妹妹；
 * - 无群体人物（加贺恭一郎、榊警官、桧川大志、桧川真穗、金森登纪子）用空 groupIds 表示，
 *   画布上的归属规则见技术选型 §5.1：无群体人物在元层单独占位，不伪造群体。
 *
 * 仍未覆盖完整原著设定：简介以外的关系描述均为占位，阶段 2 接入真实录入、阶段 3 接入
 * Relation 实体后整体替换。
 */

export const mockProject: Project = {
  id: 'project_001',
  name: '你杀了谁',
  schemaVersion: 2,
  createdAt: '2026-11-24T21:00:00+08:00',
  updatedAt: '2026-11-26T15:57:00+08:00',
}

export const mockGroups: Group[] = [
  {
    id: 'group_sakuraki',
    projectId: mockProject.id,
    name: '樱木家',
    type: 'family',
    color: '#007aff',
  },
  {
    id: 'group_kurihara',
    projectId: mockProject.id,
    name: '栗原家',
    type: 'family',
    color: '#ff2d55',
  },
  {
    id: 'group_takatsuka',
    projectId: mockProject.id,
    name: '高塚家',
    type: 'family',
    color: '#ff9500',
  },
  {
    id: 'group_kosaka',
    projectId: mockProject.id,
    name: '小坂家',
    type: 'family',
    color: '#34c759',
  },
  {
    id: 'group_yamanouchi',
    projectId: mockProject.id,
    name: '山之内家',
    type: 'family',
    color: '#af52de',
  },
]

export const mockPersons: Person[] = [
  // 樱木家
  {
    id: 'person_chizuru',
    projectId: mockProject.id,
    name: '樱木千鹤',
    aliases: ['千鹤'],
    groupIds: ['group_sakuraki'],
    description: '樱木家女主人。',
    notes: '',
  },
  {
    id: 'person_yoichi',
    projectId: mockProject.id,
    name: '樱木洋一',
    aliases: ['洋一'],
    groupIds: ['group_sakuraki'],
    description: '樱木家男主人，公司职员。',
    notes: '',
  },
  {
    id: 'person_rie',
    projectId: mockProject.id,
    name: '樱木理惠',
    aliases: ['理惠'],
    groupIds: ['group_sakuraki'],
    description: '长女，已订婚。',
    notes: '',
  },
  {
    id: 'person_masaya',
    projectId: mockProject.id,
    name: '的场雅也',
    aliases: ['雅也'],
    groupIds: ['group_sakuraki'],
    description: '樱木理惠的未婚夫。',
    notes: '',
  },
  // 栗原家
  {
    id: 'person_yumiko',
    projectId: mockProject.id,
    name: '栗原由美子',
    aliases: ['由美子'],
    groupIds: ['group_kurihara'],
    description: '栗原家女主人。',
    notes: '',
  },
  {
    id: 'person_masanao',
    projectId: mockProject.id,
    name: '栗原正则',
    aliases: ['正则'],
    groupIds: ['group_kurihara'],
    description: '栗原家男主人。',
    notes: '',
  },
  {
    id: 'person_tomoka',
    projectId: mockProject.id,
    name: '栗原朋香',
    aliases: ['朋香'],
    groupIds: ['group_kurihara'],
    description: '长女。',
    notes: '',
  },
  // 高塚家
  {
    id: 'person_keiko',
    projectId: mockProject.id,
    name: '高塚桂子',
    aliases: ['桂子'],
    groupIds: ['group_takatsuka'],
    description: '高塚家女主人。',
    notes: '',
  },
  {
    id: 'person_shunsaku',
    projectId: mockProject.id,
    name: '高塚俊策',
    aliases: ['俊策'],
    groupIds: ['group_takatsuka'],
    description: '高塚家男主人。',
    notes: '',
  },
  // 小坂家
  {
    id: 'person_nanami',
    projectId: mockProject.id,
    name: '小坂七海',
    aliases: ['七海'],
    groupIds: ['group_kosaka'],
    description: '海斗之母。',
    notes: '',
  },
  {
    id: 'person_kaito',
    projectId: mockProject.id,
    name: '小坂海斗',
    aliases: ['海斗'],
    groupIds: ['group_kosaka'],
    description: '长子。',
    notes: '',
  },
  {
    id: 'person_hitoshi',
    projectId: mockProject.id,
    name: '小坂均',
    aliases: ['均'],
    groupIds: ['group_kosaka'],
    description: '海斗之父。',
    notes: '',
  },
  // 山之内家
  {
    id: 'person_shizue',
    projectId: mockProject.id,
    name: '山之内静枝',
    aliases: ['静枝'],
    groupIds: ['group_yamanouchi'],
    description: '鹫尾春娜的姑姑。',
    notes: '',
  },
  {
    id: 'person_haruna',
    projectId: mockProject.id,
    name: '鹫尾春娜',
    aliases: ['春娜'],
    groupIds: ['group_yamanouchi'],
    description: '山之内静枝的侄女。',
    notes: '',
  },
  {
    id: 'person_eisuke',
    projectId: mockProject.id,
    name: '鹫尾英辅',
    aliases: ['英辅'],
    groupIds: ['group_yamanouchi'],
    description: '鹫尾春娜之夫。',
    notes: '',
  },
  // 未加入群体
  {
    id: 'person_tokiko',
    projectId: mockProject.id,
    name: '金森登纪子',
    aliases: ['登纪子'],
    groupIds: [],
    description: '加贺恭一郎父亲的保姆。',
    notes: '',
  },
  {
    id: 'person_kaga',
    projectId: mockProject.id,
    name: '加贺恭一郎',
    aliases: ['加贺'],
    groupIds: [],
    description: '警视厅搜查一课的刑警。',
    notes: '',
  },
  {
    id: 'person_hinokawa',
    projectId: mockProject.id,
    name: '桧川大志',
    aliases: ['大志'],
    groupIds: [],
    description: '凶手。',
    notes: '',
  },
  {
    id: 'person_sakaki',
    projectId: mockProject.id,
    name: '榊警官',
    aliases: ['榊'],
    groupIds: [],
    description: '',
    notes: '',
  },
  {
    id: 'person_mao',
    projectId: mockProject.id,
    name: '桧川真穗',
    aliases: ['久纳真穗', '真穗'],
    groupIds: [],
    description: '桧川大志的妹妹，旧姓久纳。',
    notes: '',
  },
]

/** 阶段 3：关系由用户逐条录入，初始为空，不伪造原著关系 */
export const mockRelations: Relation[] = []
