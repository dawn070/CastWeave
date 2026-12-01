import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { LeftSidebar } from '@/components/layout/left-sidebar'
import { resetStores } from '@/test/reset-stores'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'

beforeEach(resetStores)

describe('左栏人物与群体', () => {
  it('按「已分组 / 未分组」分段统计人物', () => {
    render(<LeftSidebar />)

    expect(screen.getByText('已分组 · 15')).toBeInTheDocument()
    expect(screen.getByText('未分组 · 5')).toBeInTheDocument()
    expect(screen.getByText('群体 · 5')).toBeInTheDocument()
  })

  it('输入姓名回车即可新建人物并自动选中', async () => {
    const user = userEvent.setup()
    render(<LeftSidebar />)

    await user.click(screen.getByRole('button', { name: '新增人物' }))
    await user.type(screen.getByRole('textbox', { name: '新人物姓名' }), '测试人物{Enter}')

    const created = useProjectStore.getState().persons.find((person) => person.name === '测试人物')
    expect(created).toBeDefined()
    expect(created?.groupIds).toEqual([])
    expect(useUiStore.getState().selection).toEqual({ type: 'person', id: created?.id })
    expect(screen.getByText('测试人物')).toBeInTheDocument()
    expect(screen.getByText('未分组 · 6')).toBeInTheDocument()
  })

  it('重名时不创建并显示错误', async () => {
    const user = userEvent.setup()
    render(<LeftSidebar />)

    await user.click(screen.getByRole('button', { name: '新增人物' }))
    await user.type(screen.getByRole('textbox', { name: '新人物姓名' }), '樱木千鹤{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('已存在同名人物')
    expect(useProjectStore.getState().persons).toHaveLength(20)
    expect(screen.getByRole('textbox', { name: '新人物姓名' })).toBeInTheDocument()
  })

  it('别名搜索能定位到原人物', async () => {
    const user = userEvent.setup()
    render(<LeftSidebar />)

    await user.type(screen.getByRole('textbox', { name: '搜索人物姓名或别名' }), '真穗')

    expect(screen.getByText('桧川真穗')).toBeInTheDocument()
    expect(screen.queryByText('樱木千鹤')).not.toBeInTheDocument()
    expect(screen.getByText('人物 · 1/20')).toBeInTheDocument()
    expect(screen.getByText('未分组 · 1')).toBeInTheDocument()
  })

  it('新增群体后进入群体详情，并可在左栏看到', async () => {
    const user = userEvent.setup()
    render(<LeftSidebar />)

    await user.click(screen.getByRole('button', { name: '新增群体' }))
    await user.type(screen.getByRole('textbox', { name: '新群体名称' }), '警视厅{Enter}')

    const group = useProjectStore.getState().groups.find((item) => item.name === '警视厅')
    expect(group).toBeDefined()
    expect(useUiStore.getState().selection).toEqual({ type: 'group', id: group?.id })
    expect(screen.getByText('群体 · 6')).toBeInTheDocument()
  })

  it('左栏可收起为图标窄栏，并能展开回来', async () => {
    const user = userEvent.setup()
    render(<LeftSidebar />)

    await user.click(screen.getByRole('button', { name: '收起左栏' }))
    expect(screen.getByRole('complementary', { name: '项目导航（已收起）' })).toBeInTheDocument()
    expect(useUiStore.getState().sidebarCollapsed).toBe(true)

    await user.click(screen.getByRole('button', { name: /^展开左栏$/ }))
    expect(screen.getByRole('complementary', { name: '项目导航' })).toBeInTheDocument()
    expect(useUiStore.getState().sidebarCollapsed).toBe(false)
  })
})
