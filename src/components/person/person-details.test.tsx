import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { PersonDetails } from '@/components/person/person-details'
import { resetStores } from '@/test/reset-stores'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

beforeEach(resetStores)

describe('人物详情的关系列表', () => {
  it('列出此人的出向、入向与无向关系，并标明方向', () => {
    useProjectStore.getState().createRelation({
      sourceId: 'person_chizuru',
      targetId: 'person_yoichi',
      type: '夫妻',
      directed: false,
      notes: '',
    })
    useProjectStore.getState().createRelation({
      sourceId: 'person_rie',
      targetId: 'person_chizuru',
      type: '母女',
      directed: true,
      notes: '长女',
    })

    const person = useProjectStore.getState().persons.find((item) => item.id === 'person_chizuru')!
    render(<PersonDetails person={person} />)

    expect(screen.getByText('关联关系 · 2')).toBeInTheDocument()
    expect(screen.getByText('无向 · 双方对等')).toBeInTheDocument()
    expect(screen.getByText(/有向 · 来自对方/)).toBeInTheDocument()
    expect(screen.getByText('母女')).toBeInTheDocument()
  })

  it('点击关系行进入关系详情', async () => {
    const created = useProjectStore.getState().createRelation({
      sourceId: 'person_chizuru',
      targetId: 'person_yoichi',
      type: '夫妻',
      directed: false,
      notes: '',
    })
    if (!created.ok) throw new Error('fixture failed')

    const user = userEvent.setup()
    const person = useProjectStore.getState().persons.find((item) => item.id === 'person_chizuru')!
    render(<PersonDetails person={person} />)
    await user.click(screen.getByRole('button', { name: /樱木洋一/ }))

    expect(useUiStore.getState().selection).toEqual({
      type: 'relation',
      id: created.value.id,
    })
  })

  it('没有关系时显示空状态与添加入口', () => {
    const person = useProjectStore.getState().persons.find((item) => item.id === 'person_chizuru')!
    render(<PersonDetails person={person} />)

    expect(screen.getByText('关联关系 · 0')).toBeInTheDocument()
    expect(screen.getByText('还没有关系。')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /添加/ })).toBeEnabled()
  })
})
