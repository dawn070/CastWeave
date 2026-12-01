import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { RelationDialog } from '@/components/relation/relation-dialog'
import { resetStores } from '@/test/reset-stores'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

beforeEach(resetStores)

describe('关系弹窗', () => {
  it('选择预设类型并创建无向关系', async () => {
    const user = userEvent.setup()
    useUiStore.getState().openRelationCreate('person_chizuru', 'person_yoichi')
    render(<RelationDialog />)

    expect(screen.getByRole('heading', { name: '新建关系' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '夫妻' }))
    await user.click(screen.getByRole('button', { name: '创建关系' }))

    const relations = useProjectStore.getState().relations
    expect(relations).toHaveLength(1)
    expect(relations[0]).toMatchObject({
      sourceId: 'person_chizuru',
      targetId: 'person_yoichi',
      type: '夫妻',
      directed: false,
    })
    expect(useUiStore.getState().selection).toEqual({
      type: 'relation',
      id: relations[0]!.id,
    })
    expect(useUiStore.getState().relationDialog).toBeNull()
  })

  it('自定义类型可用，默认无向，可切换为有向', async () => {
    const user = userEvent.setup()
    useUiStore.getState().openRelationCreate('person_chizuru', 'person_yoichi')
    render(<RelationDialog />)

    await user.click(screen.getByRole('button', { name: '自定义' }))
    await user.type(screen.getByRole('textbox', { name: '自定义关系类型' }), '救命恩人')
    await user.click(screen.getByRole('button', { name: /^有向/ }))
    await user.click(screen.getByRole('button', { name: '创建关系' }))

    expect(useProjectStore.getState().relations[0]).toMatchObject({
      type: '救命恩人',
      directed: true,
    })
  })

  it('同一个人作为起点与终点时报错且不创建', async () => {
    const user = userEvent.setup()
    useUiStore.getState().openRelationCreate('person_chizuru', 'person_chizuru')
    render(<RelationDialog />)

    await user.click(screen.getByRole('button', { name: '夫妻' }))
    await user.click(screen.getByRole('button', { name: '创建关系' }))

    expect(screen.getByText('不能与同一个人建立关系')).toBeInTheDocument()
    expect(useProjectStore.getState().relations).toHaveLength(0)
    expect(useUiStore.getState().relationDialog).not.toBeNull()
  })

  it('编辑既有关系：预设会把方向切到该类型的默认值', async () => {
    const created = useProjectStore.getState().createRelation({
      sourceId: 'person_chizuru',
      targetId: 'person_yoichi',
      type: '夫妻',
      directed: false,
      notes: '',
    })
    if (!created.ok) throw new Error('fixture failed')

    const user = userEvent.setup()
    useUiStore.getState().openRelationEdit(created.value.id)
    render(<RelationDialog />)

    expect(screen.getByRole('heading', { name: '编辑关系' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '父子' }))
    await user.click(screen.getByRole('button', { name: '保存关系' }))

    expect(useProjectStore.getState().relations[0]).toMatchObject({
      type: '父子',
      directed: true,
    })
    expect(useUiStore.getState().selection).toEqual({
      type: 'relation',
      id: created.value.id,
    })
  })
})
