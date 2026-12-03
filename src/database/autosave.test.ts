import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { writeActiveProjectId } from '@/database/active-project'
import { flushSave, startPersistence, stopPersistence } from '@/database/autosave'
import { castweaveDb, type StoredProject } from '@/database/db'
import { listBackups, loadStoredProject, saveStoredProject } from '@/database/project-repository'
import { mockProject } from '@/data/mock-data'
import { toProjectFile } from '@/lib/project-file'
import { currentSnapshot } from '@/services/project-snapshot'
import { usePersistenceStore } from '@/stores/persistence-store'
import { useProjectStore } from '@/stores/project-store'
import { resetStores } from '@/test/reset-stores'

const PENDING_KEY = 'novelmap:pending-snapshot'

beforeEach(async () => {
  resetStores()
  stopPersistence()
  localStorage.clear()
  await castweaveDb.projects.clear()
  await castweaveDb.backups.clear()
  usePersistenceStore.setState({ status: 'loading', lastSavedAt: null })
})

afterEach(() => {
  stopPersistence()
})

describe('启动与恢复', () => {
  it('空数据库启动时写入当前项目', async () => {
    await startPersistence()

    const stored = await loadStoredProject()
    expect(stored?.id).toBe(mockProject.id)
    expect(stored?.persons).toHaveLength(20)
    expect(usePersistenceStore.getState().status).toBe('saved')
  })

  it('启动时用已保存的数据替换示例数据', async () => {
    const snapshot = currentSnapshot()
    snapshot.persons = [
      ...snapshot.persons,
      {
        id: 'person_restored',
        projectId: snapshot.project.id,
        name: '恢复出来的人',
        aliases: [],
        groupIds: [],
        description: '',
        notes: '',
      },
    ]
    await saveStoredProject(snapshot)
    resetStores()

    await startPersistence()

    expect(useProjectStore.getState().persons.map((person) => person.id)).toContain(
      'person_restored',
    )
  })

  it('按活跃项目 ID 恢复，而不是最近保存的项目', async () => {
    const first = currentSnapshot()
    first.project = { ...first.project, id: 'project_first', name: '甲' }
    const second = currentSnapshot()
    second.project = { ...second.project, id: 'project_second', name: '乙' }
    await saveStoredProject(first)
    await new Promise((resolve) => setTimeout(resolve, 5))
    await saveStoredProject(second)

    writeActiveProjectId('project_first')
    await startPersistence()

    expect(useProjectStore.getState().project.id).toBe('project_first')
    expect(useProjectStore.getState().project.name).toBe('甲')
  })

  it('同步日志属于另一个项目时忽略，不覆盖当前项目', async () => {
    const active = currentSnapshot()
    active.project = { ...active.project, id: 'project_active', name: '当前' }
    await saveStoredProject(active)

    const other = currentSnapshot()
    other.project = { ...other.project, id: 'project_other', name: '另一个' }
    localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({
        savedAt: Date.now() + 5000,
        projectId: 'project_other',
        file: toProjectFile(other),
      }),
    )

    writeActiveProjectId('project_active')
    await startPersistence()

    expect(useProjectStore.getState().project.id).toBe('project_active')
    expect(localStorage.getItem(PENDING_KEY)).toBeNull()
  })

  it('损坏的本地数据先备份，再以示例数据启动', async () => {
    const broken = {
      id: 'project_broken',
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      project: { ...mockProject, id: '' },
      groups: [],
      persons: [],
      relations: [],
      layouts: [],
      viewState: { viewport: null, collapsedGroupIds: [] },
    } as StoredProject
    await castweaveDb.projects.put(broken)

    await startPersistence()

    const backups = await listBackups()
    expect(backups).toHaveLength(1)
    expect(backups[0]?.reason).toBe('corrupt')
    expect(useProjectStore.getState().persons).toHaveLength(20)
    expect(usePersistenceStore.getState().status).toBe('saved')
  })

  it('旧版空白示例项目在启动时补全示例关系', async () => {
    // 模拟旧安装包写入的示例：人物完整、关系为空、时间戳未变
    await saveStoredProject(currentSnapshot())
    resetStores()

    await startPersistence()

    expect(useProjectStore.getState().relations).toHaveLength(18)
    expect((await loadStoredProject())?.relations).toHaveLength(18)
  })

  it('用户编辑过的示例项目不会被补全关系覆盖', async () => {
    const edited = currentSnapshot()
    edited.project = { ...edited.project, updatedAt: new Date().toISOString() }
    await saveStoredProject(edited)
    resetStores()

    await startPersistence()

    expect(useProjectStore.getState().relations).toHaveLength(0)
  })

  it('数据库写入未完成时，用关闭前的同步日志恢复最新修改', async () => {
    const snapshot = currentSnapshot()
    snapshot.persons = [
      ...snapshot.persons,
      {
        id: 'person_journal',
        projectId: snapshot.project.id,
        name: '日志恢复的人',
        aliases: [],
        groupIds: [],
        description: '',
        notes: '',
      },
    ]
    localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({ savedAt: Date.now() + 5000, file: toProjectFile(snapshot) }),
    )

    await startPersistence()

    expect(useProjectStore.getState().persons.map((person) => person.id)).toContain(
      'person_journal',
    )
    expect(localStorage.getItem(PENDING_KEY)).toBeNull()
  })

  it('数据库比日志新时忽略并清除过期日志', async () => {
    const snapshot = currentSnapshot()
    snapshot.persons = [
      ...snapshot.persons,
      {
        id: 'person_saved',
        projectId: snapshot.project.id,
        name: '已保存的人',
        aliases: [],
        groupIds: [],
        description: '',
        notes: '',
      },
    ]
    await saveStoredProject(snapshot)
    localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({ savedAt: Date.now() - 10_000, file: toProjectFile(currentSnapshot()) }),
    )

    await startPersistence()

    expect(useProjectStore.getState().persons.map((person) => person.id)).toContain('person_saved')
    expect(localStorage.getItem(PENDING_KEY)).toBeNull()
  })
})

describe('自动保存', () => {
  it('flushSave 立即把修改写入数据库', async () => {
    await startPersistence()
    useProjectStore.getState().createPerson('新角色')

    await flushSave()

    const stored = await loadStoredProject()
    expect(stored?.persons.some((person) => person.name === '新角色')).toBe(true)
  })

  it('普通修改经防抖后自动落盘', async () => {
    await startPersistence()
    useProjectStore.getState().createGroup('新群体')

    await new Promise((resolve) => setTimeout(resolve, 900))

    const stored = await loadStoredProject()
    expect(stored?.groups.some((group) => group.name === '新群体')).toBe(true)
  })
})
