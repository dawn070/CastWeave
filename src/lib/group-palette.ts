import type { ResolvedTheme } from '@/stores/theme-store'

/**
 * 群体配色：Apple 系统色板（浅色）及其深色变体。
 *
 * 群组的 color 字段仍保存浅色 hex（数据模型不变）；
 * 深色界面与深色导出在渲染时映射到对应亮一档的系统色。
 * 阶段 5 及更早的项目里保存的是旧调色板，这里一并映射到新色板，
 * 避免同一份数据在画布、列表与导出里出现两套颜色。
 */

export interface SystemColorPair {
  light: string
  dark: string
  /** 旧版本存储的同族颜色，读取时归一化 */
  legacy?: string
}

export const SYSTEM_COLORS: SystemColorPair[] = [
  { light: '#007aff', dark: '#0a84ff', legacy: '#2563eb' },
  { light: '#ff2d55', dark: '#ff6482', legacy: '#db2777' },
  { light: '#ff9500', dark: '#ff9f0a', legacy: '#ea580c' },
  { light: '#34c759', dark: '#30d158', legacy: '#059669' },
  { light: '#af52de', dark: '#bf5af2', legacy: '#7c3aed' },
  { light: '#30b0c7', dark: '#40c8e0', legacy: '#0891b2' },
  { light: '#ffcc00', dark: '#ffd60a', legacy: '#ca8a04' },
  { light: '#8e8e93', dark: '#98989d', legacy: '#64748b' },
]

/** 调色板本体：群体表单里的可选颜色（浅色模式下的值） */
export const GROUP_COLORS = SYSTEM_COLORS.map((color) => color.light)

/** 未分组人物的中性色 */
export const UNGROUPED_COLOR = SYSTEM_COLORS[7]!.light

const LOOKUP = new Map<string, SystemColorPair>()
for (const pair of SYSTEM_COLORS) {
  LOOKUP.set(pair.light.toLowerCase(), pair)
  LOOKUP.set(pair.dark.toLowerCase(), pair)
  if (pair.legacy) LOOKUP.set(pair.legacy.toLowerCase(), pair)
}

/**
 * 按主题解析群体颜色。
 * 未知颜色（用户自定义或将来新增）原样返回：浅色用于浅色主题，深色时原样使用，
 * 不猜测亮度，避免把用户选的颜色改掉。
 */
export function resolveGroupColor(color: string, theme: ResolvedTheme): string {
  const pair = LOOKUP.get(color.toLowerCase())
  if (!pair) return color
  return theme === 'dark' ? pair.dark : pair.light
}

/** 带透明度的颜色（8 位 hex）。仅接受 #rrggbb，其他值原样返回并交给 color-mix 兜底 */
export function withAlpha(color: string, alpha: number): string {
  const hex = color.replace('#', '')
  if (hex.length !== 6 || !/^[0-9a-f]{6}$/i.test(hex)) return color
  const value = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
  return `#${hex}${value.toString(16).padStart(2, '0')}`
}
