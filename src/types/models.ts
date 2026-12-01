/**
 * 与任务书 §5 对齐的最小数据模型。
 *
 * 阶段 1 定义 Project / Person / Group；阶段 3 加入 Relation；阶段 4 加入 NodeLayout。
 * 所有实体都使用稳定 ID，展示状态（坐标、视口）不进入业务数据。
 */

export type GroupType = 'family' | 'org' | 'school' | 'other'

/** 人物性别；未填写表示未知，不显示符号，也不参与关系过滤 */
export type Gender = 'male' | 'female'

export interface Project {
  id: string
  name: string
  schemaVersion: number
  createdAt: string
  updatedAt: string
}

export interface Person {
  id: string
  projectId: string
  name: string
  /** 可选：未填写时按未知处理，不显示符号、不排除任何关系 */
  gender?: Gender
  aliases: string[]
  /** 第一个元素是主群体，画布上只显示主群体（技术选型 §3.3） */
  groupIds: string[]
  description: string
  notes: string
}

export interface Group {
  id: string
  projectId: string
  name: string
  type: GroupType
  /** 画布与列表中的区分色 */
  color: string
}

export interface Relation {
  id: string
  projectId: string
  sourceId: string
  targetId: string
  /** 预设类型的标签或用户输入的自定义类型 */
  type: string
  /** 有向：箭头从 sourceId 指向 targetId；无向：双方对等 */
  directed: boolean
  notes: string
}

/**
 * 画布坐标（展示状态，与人物基本信息分离，任务书 §5.5）。
 * x / y 是画布绝对坐标、节点左上角；pinned 表示用户手动拖动过，
 * 「重新自动布局」默认不移动 pinned 节点。
 */
export interface NodeLayout {
  personId: string
  projectId: string
  x: number
  y: number
  pinned: boolean
}
