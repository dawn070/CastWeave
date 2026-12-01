import { describe, expect, it } from 'vitest'

import {
  GROUP_COLORS,
  resolveGroupColor,
  SYSTEM_COLORS,
  UNGROUPED_COLOR,
  withAlpha,
} from '@/lib/group-palette'

describe('群体配色', () => {
  it('浅色与深色分别使用系统色板的两档颜色', () => {
    expect(resolveGroupColor('#007aff', 'light')).toBe('#007aff')
    expect(resolveGroupColor('#007aff', 'dark')).toBe('#0a84ff')
    expect(resolveGroupColor('#ff2d55', 'dark')).toBe('#ff6482')
  })

  it('阶段 5 及更早的旧调色板归一化到新色板', () => {
    expect(resolveGroupColor('#2563eb', 'light')).toBe('#007aff')
    expect(resolveGroupColor('#2563eb', 'dark')).toBe('#0a84ff')
    expect(resolveGroupColor('#64748b', 'light')).toBe(UNGROUPED_COLOR)
  })

  it('未知颜色原样返回，不擅自改写用户选择', () => {
    expect(resolveGroupColor('#123456', 'light')).toBe('#123456')
    expect(resolveGroupColor('#123456', 'dark')).toBe('#123456')
  })

  it('可选色板是系统色板的浅色值，共 8 个', () => {
    expect(GROUP_COLORS).toEqual(SYSTEM_COLORS.map((pair) => pair.light))
    expect(new Set(GROUP_COLORS).size).toBe(8)
  })

  it('withAlpha 追加 8 位透明度，非法值原样返回', () => {
    expect(withAlpha('#007aff', 0.16)).toBe('#007aff29')
    expect(withAlpha('var(--primary)', 0.5)).toBe('var(--primary)')
  })
})
