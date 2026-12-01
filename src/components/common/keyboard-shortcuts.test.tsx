import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { KeyboardShortcuts } from '@/components/common/keyboard-shortcuts'
import { resetStores } from '@/test/reset-stores'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

const project = () => useProjectStore.getState()
const ui = () => useUiStore.getState()

beforeEach(resetStores)

describe('键盘删除与撤回', () => {
  it('选中单个人物按 Delete 直接删除', () => {
    render(<KeyboardShortcuts />)
    ui().selectPerson('person_chizuru')

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(project().persons).toHaveLength(19)
    expect(project().persons.some((person) => person.id === 'person_chizuru')).toBe(false)
  })

  it('删除单条关系直接生效，不影响人物', () => {
    const created = project().createRelation({
      sourceId: 'person_chizuru',
      targetId: 'person_yoichi',
      type: '夫妻',
      directed: false,
      notes: '',
    })
    if (!created.ok) throw new Error('fixture failed')
    render(<KeyboardShortcuts />)
    ui().selectRelation(created.value.id)

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(project().relations).toHaveLength(0)
    expect(project().persons).toHaveLength(20)
  })

  it('选中多个人物时先确认，确认后一次删除', async () => {
    const user = userEvent.setup()
    render(<KeyboardShortcuts />)
    ui().selectPerson('person_chizuru')
    ui().togglePersonSelection('person_yoichi')

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
    expect(project().persons).toHaveLength(20)

    await user.click(screen.getByRole('button', { name: /^删除$/ }))
    expect(project().persons).toHaveLength(18)
    expect(project().persons.some((person) => person.id === 'person_chizuru')).toBe(false)
    expect(project().persons.some((person) => person.id === 'person_yoichi')).toBe(false)
  })

  it('删除群体需要确认，取消后不删除', async () => {
    const user = userEvent.setup()
    render(<KeyboardShortcuts />)
    ui().selectGroup('group_sakuraki')

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '取消' }))

    expect(project().groups.some((group) => group.id === 'group_sakuraki')).toBe(true)
    expect(project().persons).toHaveLength(20)
  })

  it('Ctrl+Z 撤回上一步修改', () => {
    render(<KeyboardShortcuts />)
    project().createPerson('快捷键撤回')
    expect(project().persons).toHaveLength(21)

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })

    expect(project().persons).toHaveLength(20)
    expect(project().persons.some((person) => person.name === '快捷键撤回')).toBe(false)
  })
})
