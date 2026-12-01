import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 模拟「启动时读取数据库失败」：其余仓库函数保持真实实现
vi.mock('@/database/project-repository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/database/project-repository')>()
  return {
    ...actual,
    loadStoredProject: vi.fn(async () => {
      throw new Error('模拟读取失败')
    }),
  }
})

import { startPersistence, stopPersistence } from '@/database/autosave'
import { castweaveDb } from '@/database/db'
import { usePersistenceStore } from '@/stores/persistence-store'
import { useProjectStore } from '@/stores/project-store'
import { resetStores } from '@/test/reset-stores'

beforeEach(async () => {
  resetStores()
  stopPersistence()
  localStorage.clear()
  await castweaveDb.projects.clear()
  usePersistenceStore.setState({ status: 'loading', lastSavedAt: null })
})

afterEach(() => {
  stopPersistence()
})

describe('读取失败保护', () => {
  it('读取本地数据失败时停止自动保存，不写入示例数据', async () => {
    await startPersistence()

    expect(usePersistenceStore.getState().status).toBe('load-error')

    // 即便用户继续操作，也不能把内存中的示例数据写回去覆盖原项目
    useProjectStore.getState().createPerson('不应被写入')
    await new Promise((resolve) => setTimeout(resolve, 800))

    expect(usePersistenceStore.getState().status).toBe('load-error')
    await expect(castweaveDb.projects.count()).resolves.toBe(0)
  })
})
