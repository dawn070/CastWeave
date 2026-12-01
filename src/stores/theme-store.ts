import { create } from 'zustand'

/**
 * 主题模式（阶段 6）：浅色 / 深色 / 跟随系统。
 *
 * 显示偏好，不写入项目数据，只存在本机 localStorage。
 * index.html 里的内联脚本会在首帧前应用一次，避免深色模式闪白；
 * 这里负责运行期的切换与系统主题变化监听。
 */

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'novelmap:theme'

export function readThemeMode(): ThemeMode {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (value === 'light' || value === 'dark' || value === 'system') return value
  } catch {
    // 隐私模式或 localStorage 被禁用时按跟随系统处理
  }
  return 'system'
}

export function systemTheme(): ResolvedTheme {
  try {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === 'system' ? systemTheme() : mode
}

export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(mode)
  const root = document.documentElement
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
  return resolved
}

interface ThemeState {
  mode: ThemeMode
  resolved: ResolvedTheme
  setMode: (mode: ThemeMode) => void
  /** 跟随系统时，系统切换后重新解析（由 App 的监听器调用） */
  syncSystem: () => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: readThemeMode(),
  resolved: resolveTheme(readThemeMode()),
  setMode: (mode) => {
    try {
      localStorage.setItem(STORAGE_KEY, mode)
    } catch {
      // 存不下时只在本次会话生效
    }
    set({ mode, resolved: applyTheme(mode) })
  },
  syncSystem: () => {
    if (get().mode !== 'system') return
    set({ resolved: applyTheme('system') })
  },
}))

/** 应用当前主题并监听系统配色变化；返回取消监听的函数 */
export function startThemeSync(): () => void {
  applyTheme(useThemeStore.getState().mode)
  let query: MediaQueryList | null = null
  try {
    query = window.matchMedia('(prefers-color-scheme: dark)')
  } catch {
    query = null
  }
  const handleChange = () => useThemeStore.getState().syncSystem()
  query?.addEventListener('change', handleChange)
  return () => query?.removeEventListener('change', handleChange)
}
