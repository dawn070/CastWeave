import { create } from 'zustand'

/** 本地保存状态：顶栏据此显示「保存中 / 已保存 15:42 / 保存失败 / 读取失败」 */
export type PersistenceStatus = 'loading' | 'saving' | 'saved' | 'error' | 'load-error'

interface PersistenceState {
  status: PersistenceStatus
  lastSavedAt: string | null
}

export const usePersistenceStore = create<PersistenceState>(() => ({
  status: 'loading',
  lastSavedAt: null,
}))
