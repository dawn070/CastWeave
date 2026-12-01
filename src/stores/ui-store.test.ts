import { beforeEach, describe, expect, it } from 'vitest'

import { resetStores } from '@/test/reset-stores'
import { useProjectStore } from '@/stores/project-store'
import { isEditDirty, useUiStore } from '@/stores/ui-store'

const ui = () => useUiStore.getState()
const findPerson = (id: string) =>
  useProjectStore.getState().persons.find((person) => person.id === id)
const chizuru = () => findPerson('person_chizuru')!

beforeEach(resetStores)

describe('内联编辑草稿', () => {
  it('开始编辑时没有未保存修改', () => {
    ui().startPersonEdit(chizuru())

    expect(ui().edit?.type).toBe('person')
    expect(ui().selection).toEqual({ type: 'person', id: 'person_chizuru' })
    expect(isEditDirty(ui().edit)).toBe(false)
  })

  it('修改草稿标记为未保存，保存后写回数据仓库并退出编辑', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ name: '樱木千鹤（改）' })

    expect(isEditDirty(ui().edit)).toBe(true)
    ui().saveEdit()

    expect(ui().edit).toBeNull()
    expect(findPerson('person_chizuru')?.name).toBe('樱木千鹤（改）')
  })

  it('把值改回原样后不再视为未保存', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ name: '临时' })
    ui().updatePersonDraft({ name: chizuru().name })

    expect(isEditDirty(ui().edit)).toBe(false)
  })

  it('群体编辑同样支持草稿与保存', () => {
    const group = useProjectStore.getState().groups[0]!
    ui().startGroupEdit(group)
    ui().updateGroupDraft({ color: '#000000' })

    expect(isEditDirty(ui().edit)).toBe(true)
    ui().saveEdit()
    expect(useProjectStore.getState().groups[0]?.color).toBe('#000000')
  })
})

describe('切换选中对象时的未保存守卫', () => {
  it('有未保存修改时挂起切换，当前选中与草稿保持不变', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ name: '临时' })
    ui().selectGroup('group_kurihara')

    expect(ui().selection).toEqual({ type: 'person', id: 'person_chizuru' })
    expect(ui().pendingSelection).toEqual({ value: { type: 'group', id: 'group_kurihara' } })
    expect(ui().edit).not.toBeNull()
  })

  it('确认放弃修改后完成切换并清空草稿', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ name: '临时' })
    ui().selectGroup('group_kurihara')
    ui().confirmPendingSelection()

    expect(ui().selection).toEqual({ type: 'group', id: 'group_kurihara' })
    expect(ui().edit).toBeNull()
    expect(ui().pendingSelection).toBeNull()
  })

  it('取消挂起后继续保留草稿', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ name: '临时' })
    ui().selectGroup('group_kurihara')
    ui().cancelPendingSelection()

    expect(ui().pendingSelection).toBeNull()
    expect(ui().selection).toEqual({ type: 'person', id: 'person_chizuru' })
    expect(ui().edit).not.toBeNull()
  })

  it('没有未保存修改时直接切换并退出编辑', () => {
    ui().startPersonEdit(chizuru())
    ui().selectGroup('group_kurihara')

    expect(ui().selection).toEqual({ type: 'group', id: 'group_kurihara' })
    expect(ui().edit).toBeNull()
    expect(ui().pendingSelection).toBeNull()
  })

  it('编辑中点击当前对象不退出编辑', () => {
    ui().startPersonEdit(chizuru())
    ui().selectPerson('person_chizuru')

    expect(ui().edit).not.toBeNull()
  })

  it('返回概览同样受守卫保护', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ notes: '未保存' })
    ui().clearSelection()

    expect(ui().pendingSelection).toEqual({ value: null })
    expect(ui().selection).toEqual({ type: 'person', id: 'person_chizuru' })

    ui().confirmPendingSelection()
    expect(ui().selection).toBeNull()
    expect(ui().edit).toBeNull()
  })
})

describe('关系选中与弹窗', () => {
  it('没有未保存修改时，选择关系会进入关系详情并退出编辑', () => {
    ui().startPersonEdit(chizuru())
    ui().selectRelation('relation_test')

    expect(ui().selection).toEqual({ type: 'relation', id: 'relation_test' })
    expect(ui().edit).toBeNull()
  })

  it('人物有未保存修改时，选择关系被挂起', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ notes: '未保存' })
    ui().selectRelation('relation_test')

    expect(ui().selection).toEqual({ type: 'person', id: 'person_chizuru' })
    expect(ui().pendingSelection).toEqual({ value: { type: 'relation', id: 'relation_test' } })
  })

  it('打开与关闭新建关系弹窗，目标可预填或为空', () => {
    ui().openRelationCreate('person_chizuru', 'person_yoichi')
    expect(ui().relationDialog).toEqual({
      mode: 'create',
      sourceId: 'person_chizuru',
      targetId: 'person_yoichi',
    })

    ui().closeRelationDialog()
    expect(ui().relationDialog).toBeNull()

    ui().openRelationCreate('person_chizuru')
    expect(ui().relationDialog).toEqual({
      mode: 'create',
      sourceId: 'person_chizuru',
      targetId: '',
    })
  })

  it('打开编辑关系弹窗', () => {
    ui().openRelationEdit('relation_test')
    expect(ui().relationDialog).toEqual({ mode: 'edit', relationId: 'relation_test' })
  })

  it('删除后清理选中、编辑与关系弹窗', () => {
    ui().selectRelation('relation_test')
    ui().openRelationEdit('relation_test')
    ui().clearAfterDelete()

    expect(ui().selection).toBeNull()
    expect(ui().edit).toBeNull()
    expect(ui().relationDialog).toBeNull()
  })
})

describe('画布折叠与定位（阶段 4）', () => {
  it('折叠与展开群体互不影响其他群体', () => {
    ui().toggleGroupCollapsed('group_sakuraki')
    ui().toggleGroupCollapsed('group_kurihara')
    expect(ui().collapsedGroupIds).toEqual(['group_sakuraki', 'group_kurihara'])

    ui().toggleGroupCollapsed('group_sakuraki')
    expect(ui().collapsedGroupIds).toEqual(['group_kurihara'])
  })

  it('定位会选中人物并生成新的定位请求序号', () => {
    ui().locatePerson('person_kaga')
    const first = ui().focusRequest

    expect(ui().selection).toEqual({ type: 'person', id: 'person_kaga' })
    expect(first).toEqual({ personId: 'person_kaga', token: expect.any(Number) })

    // 连续定位同一个人也要重新居中
    ui().locatePerson('person_kaga')
    expect(ui().focusRequest?.token).toBeGreaterThan(first!.token)
  })

  it('有未保存修改时定位只挂起，不切换选中', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ name: '樱木千鹤（改）' })

    ui().locatePerson('person_kaga')

    expect(ui().selection).toEqual({ type: 'person', id: 'person_chizuru' })
    expect(ui().pendingSelection?.value).toEqual({ type: 'person', id: 'person_kaga' })
  })
})

describe('画布多选（ctrl+点击）', () => {
  it('ctrl+点击把人物加入多选，再点一次移除', () => {
    ui().selectPerson('person_chizuru')
    ui().togglePersonSelection('person_kaga')

    expect(ui().selection).toEqual({ type: 'person', id: 'person_chizuru' })
    expect(ui().additionalSelection).toEqual([{ type: 'person', id: 'person_kaga' }])

    ui().togglePersonSelection('person_kaga')
    expect(ui().additionalSelection).toEqual([])
  })

  it('人物与群体可以混选', () => {
    ui().selectPerson('person_chizuru')
    ui().toggleGroupSelection('group_kurihara')

    expect(ui().additionalSelection).toEqual([{ type: 'group', id: 'group_kurihara' }])
  })

  it('普通点击清空多选', () => {
    ui().selectPerson('person_chizuru')
    ui().togglePersonSelection('person_kaga')

    ui().selectPerson('person_rie')

    expect(ui().selection).toEqual({ type: 'person', id: 'person_rie' })
    expect(ui().additionalSelection).toEqual([])
  })

  it('ctrl+点击主选中会把主选中顺延到其余选中项', () => {
    ui().selectPerson('person_chizuru')
    ui().togglePersonSelection('person_kaga')

    ui().togglePersonSelection('person_chizuru')

    expect(ui().selection).toEqual({ type: 'person', id: 'person_kaga' })
    expect(ui().additionalSelection).toEqual([])
  })

  it('没有主选中时 ctrl+点击成为主选中', () => {
    ui().togglePersonSelection('person_kaga')

    expect(ui().selection).toEqual({ type: 'person', id: 'person_kaga' })
    expect(ui().additionalSelection).toEqual([])
  })

  it('编辑草稿未保存时 ctrl+点击被忽略', () => {
    ui().startPersonEdit(chizuru())
    ui().updatePersonDraft({ name: '樱木千鹤（改）' })

    ui().togglePersonSelection('person_kaga')

    expect(ui().additionalSelection).toEqual([])
  })

  it('清空附加选中保留主选中', () => {
    ui().selectPerson('person_chizuru')
    ui().togglePersonSelection('person_kaga')

    ui().clearAdditionalSelection()

    expect(ui().selection).toEqual({ type: 'person', id: 'person_chizuru' })
    expect(ui().additionalSelection).toEqual([])
  })
})
