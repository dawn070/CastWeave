import { beforeEach, describe, expect, it } from 'vitest'

import { applyTheme, readThemeMode, resolveTheme, useThemeStore } from '@/stores/theme-store'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ''
  useThemeStore.setState({ mode: 'system', resolved: 'light' })
})

describe('主题模式', () => {
  it('没有保存过时默认跟随系统', () => {
    expect(readThemeMode()).toBe('system')
  })

  it('只接受三个合法值，其它内容按跟随系统处理', () => {
    localStorage.setItem('novelmap:theme', 'dark')
    expect(readThemeMode()).toBe('dark')
    localStorage.setItem('novelmap:theme', 'sepia')
    expect(readThemeMode()).toBe('system')
  })

  it('显式模式直接解析，不依赖系统配色', () => {
    expect(resolveTheme('light')).toBe('light')
    expect(resolveTheme('dark')).toBe('dark')
    // jsdom 没有 matchMedia，系统模式回落到浅色
    expect(resolveTheme('system')).toBe('light')
  })

  it('applyTheme 切换 dark class 与 color-scheme', () => {
    expect(applyTheme('dark')).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe('dark')

    applyTheme('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('切换模式会持久化并同步应用到文档', () => {
    useThemeStore.getState().setMode('dark')

    expect(localStorage.getItem('novelmap:theme')).toBe('dark')
    expect(useThemeStore.getState().mode).toBe('dark')
    expect(useThemeStore.getState().resolved).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
