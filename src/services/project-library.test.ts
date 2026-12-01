import 'fake-indexeddb/auto'

import { beforeEach, describe, expect, it } from 'vitest'

import { flushSave, stopPersistence } from '@/database/autosave'
import { castweaveDb } from '@/database/db'
import {
  listBackups,
  listStoredProjects,
  loadStoredProjectById,
} from '@/database/project-repository'
import {
  createProject,
  deleteProject,
  listProjectSummaries,
  renameProject,
  switchProject,
} from '@/services/project-library'
import { useProjectStore } from '@/stores/project-store'
import { useUiStore } from '@/stores/ui-store'
import { resetStores } from '@/test/reset-stores'

beforeEach(async () => {
  resetStores()
  stopPersistence()
  localStorage.clear()
  await castweaveDb.projects.clear()
  await castweaveDb.backups.clear()
})

describe('项目管理', () => {
  it('新建项目后进入空白项目，原项目仍保留', async () => {
    const result = await createProject('第二本小说')

    expect(result.ok).toBe(true)
    const state = useProjectStore.getState()
    expect(state.project.name).toBe('第二本小说')
    expect(state.persons).toHaveLength(0)
    expect(state.groups).toHaveLength(0)
    expect(state.relations).toHaveLength(0)

    const names = (await listStoredProjects()).map((row) => row.project.name).sort()
    expect(names).toEqual(['你杀了谁', '第二本小说'].sort())
  })

  it('拒绝空名称与同名项目', async () => {
    await expect(createProject('   ')).resolves.toEqual({
      ok: false,
      error: '请输入小说名称',
    })
    await createProject('同名小说')
    await expect(createProject('同名小说')).resolves.toEqual({
      ok: false,
      error: '已存在同名项目',
    })
  })

  it('切换项目后数据互相隔离', async () => {
    const first = await createProject('甲')
    if (!first.ok) throw new Error(first.error)
    useProjectStore.getState().createPerson('甲项目的人')
    await flushSave()

    const second = await createProject('乙')
    if (!second.ok) throw new Error(second.error)
    expect(useProjectStore.getState().persons).toHaveLength(0)

    await expect(switchProject(first.value.id)).resolves.toEqual({ ok: true })
    expect(useProjectStore.getState().persons.map((person) => person.name)).toEqual(['甲项目的人'])

    await expect(switchProject(second.value.id)).resolves.toEqual({ ok: true })
    expect(useProjectStore.getState().persons).toHaveLength(0)
  })

  it('重命名当前项目并持久化；重名被拒绝', async () => {
    const created = await createProject('旧名称')
    if (!created.ok) throw new Error(created.error)

    await expect(renameProject('新名称')).resolves.toEqual({ ok: true })
    expect(useProjectStore.getState().project.name).toBe('新名称')

    const stored = await loadStoredProjectById(created.value.id)
    expect(stored?.project.name).toBe('新名称')

    await expect(renameProject('你杀了谁')).resolves.toEqual({
      ok: false,
      error: '已存在同名项目',
    })
  })

  it('删除当前项目后打开剩余项目', async () => {
    const first = await createProject('甲')
    if (!first.ok) throw new Error(first.error)
    const second = await createProject('乙')
    if (!second.ok) throw new Error(second.error)

    await expect(deleteProject(second.value.id)).resolves.toEqual({ ok: true })
    expect(useProjectStore.getState().project.name).toBe('甲')
    expect((await listStoredProjects()).map((row) => row.project.name)).not.toContain('乙')
    // 删除前自动留一份可恢复的备份
    expect((await listBackups()).map((backup) => backup.reason)).toContain('delete-project')
  })

  it('删除最后一个项目后创建空白项目', async () => {
    const created = await createProject('唯一项目')
    if (!created.ok) throw new Error(created.error)

    await deleteProject(created.value.id)
    const rows = await listStoredProjects()
    const mock = rows.find((row) => row.project.name === '你杀了谁')
    if (mock) {
      await deleteProject(mock.id)
    }

    expect(useProjectStore.getState().project.name).toBe('未命名项目')
    expect(useProjectStore.getState().persons).toHaveLength(0)
    expect((await listStoredProjects()).map((row) => row.project.name)).toEqual(['未命名项目'])
  })

  it('存在未保存的编辑时，切换 / 新建项目被阻止', async () => {
    useProjectStore.getState().createPerson('待编辑的人')
    const person = useProjectStore.getState().persons.find((item) => item.name === '待编辑的人')!
    useUiStore.getState().startPersonEdit(person)
    useUiStore.getState().updatePersonDraft({ name: '改了一半' })

    await expect(createProject('另一个项目')).resolves.toEqual({
      ok: false,
      error: '当前有未保存的人物或群体修改，请先保存或取消',
    })
  })

  it('项目列表按更新时间倒序返回摘要', async () => {
    await createProject('新一点的项目')
    const summaries = await listProjectSummaries()

    expect(summaries[0]?.name).toBe('新一点的项目')
    expect(summaries[0]).toMatchObject({ persons: 0, groups: 0, relations: 0 })
  })
})
