import { GROUP_COLORS } from '@/lib/group-palette'
import type { GroupType } from '@/types/models'

export const GROUP_TYPE_LABELS: Record<GroupType, string> = {
  family: '家庭',
  org: '组织',
  school: '学校',
  other: '其他',
}

export const GROUP_TYPE_OPTIONS: { value: GroupType; label: string }[] = (
  Object.keys(GROUP_TYPE_LABELS) as GroupType[]
).map((value) => ({ value, label: GROUP_TYPE_LABELS[value] }))

export { GROUP_COLORS }

/** 新建群体时按顺序取第一个未被占用的颜色 */
export function nextGroupColor(usedColors: string[]): string {
  return (
    GROUP_COLORS.find((color) => !usedColors.includes(color)) ??
    GROUP_COLORS[usedColors.length % GROUP_COLORS.length]
  )
}
