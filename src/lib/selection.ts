import { primaryGroupOf } from '@/lib/graph-layout'
import type { Person } from '@/types/models'

/**
 * 画布多选：把「选中的人物 + 选中群体的全体成员」展开成要一起移动的人物 ID 集合。
 *
 * 选中项用结构化类型（与 ui-store 的 Selection 兼容），避免 lib 依赖 store。
 * 规则：
 * - 选中的人物直接加入；
 * - 选中的群体展开为它的成员（画布上只显示主群体成员，与实际可见区域一致）；
 * - 没有选中任何人物/群体时返回空集合，由调用方决定只移动被拖动的对象。
 */
export interface SelectionLike {
  type: 'person' | 'group' | 'relation'
  id: string
}

export function selectedPersonIds(
  selections: Array<SelectionLike | null | undefined>,
  persons: Person[],
): string[] {
  const personIds = new Set<string>()
  const groupIds = new Set<string>()

  for (const selection of selections) {
    if (!selection) continue
    if (selection.type === 'person') personIds.add(selection.id)
    else if (selection.type === 'group') groupIds.add(selection.id)
  }

  for (const person of persons) {
    const primary = primaryGroupOf(person)
    if (primary !== null && groupIds.has(primary)) personIds.add(person.id)
  }

  return [...personIds]
}
