import 'fake-indexeddb/auto'

import { beforeEach, describe, expect, it } from 'vitest'

import { castweaveDb } from '@/database/db'
import {
  BACKUP_LIMIT,
  deleteStoredProject,
  listBackups,
  listStoredProjects,
  loadStoredProject,
  loadStoredProjectById,
  saveBackup,
  saveStoredProject,
} from '@/database/project-repository'
import { mockGroups, mockPersons, mockProject, mockRelations } from '@/data/mock-data'
import type { CastWeaveProject } from '@/lib/project-file'

function snapshot(projectId = mockProject.id, name = mockProject.name): CastWeaveProject {
  return {
    project: { ...mockProject, id: projectId, name },
    groups: mockGroups.map((group) => ({ ...group, projectId })),
    persons: mockPersons.map((person) => ({ ...person, projectId })),
    relations: mockRelations.map((relation) => ({ ...relation, projectId })),
    layouts: [{ personId: mockPersons[0]!.id, projectId, x: 12, y: 34, pinned: true }],
    viewState: { viewport: { x: -4, y: 8, zoom: 0.9 }, collapsedGroupIds: [] },
  }
}

beforeEach(async () => {
  await castweaveDb.projects.clear()
  await castweaveDb.backups.clear()
})

describe('项目仓库', () => {
  it('没有保存过数据时返回 null', async () => {
    await expect(loadStoredProject()).resolves.toBeNull()
  })

  it('保存后能完整读回项目与坐标', async () => {
    await saveStoredProject(snapshot())

    const stored = await loadStoredProject()
    expect(stored).toMatchObject({ id: mockProject.id, schemaVersion: 2 })
    expect(stored?.persons).toHaveLength(mockPersons.length)
    expect(stored?.layouts[0]).toMatchObject({ x: 12, y: 34, pinned: true })
    expect(stored?.viewState.viewport).toEqual({ x: -4, y: 8, zoom: 0.9 })
    expect(typeof stored?.savedAt).toBe('string')
  })

  it('不同项目各占一行，互不覆盖', async () => {
    await saveStoredProject(snapshot('project_old', '旧项目'))
    await saveStoredProject(snapshot('project_new', '新项目'))

    const rows = await listStoredProjects()
    expect(rows.map((row) => row.id).sort()).toEqual(['project_new', 'project_old'])
  })

  it('可以按 ID 读取与删除项目', async () => {
    await saveStoredProject(snapshot('project_a', '甲'))
    await saveStoredProject(snapshot('project_b', '乙'))

    await expect(loadStoredProjectById('project_a')).resolves.toMatchObject({
      project: { name: '甲' },
    })
    await deleteStoredProject('project_a')

    await expect(loadStoredProjectById('project_a')).resolves.toBeNull()
    await expect(listStoredProjects()).resolves.toHaveLength(1)
    // 最近保存的兜底仍然可用
    await expect(loadStoredProject()).resolves.toMatchObject({ id: 'project_b' })
  })
})

describe('自动备份', () => {
  it(`只保留最近 ${BACKUP_LIMIT} 份`, async () => {
    for (let index = 0; index < BACKUP_LIMIT + 2; index++) {
      await saveBackup(`reason-${index}`, { index })
    }

    const backups = await listBackups()
    expect(backups).toHaveLength(BACKUP_LIMIT)
    expect(backups.map((backup) => backup.reason)).not.toContain('reason-0')
    expect(backups.at(-1)?.reason).toBe(`reason-${BACKUP_LIMIT + 1}`)
  })
})
