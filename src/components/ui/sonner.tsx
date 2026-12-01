import { Toaster as Sonner, type ToasterProps } from 'sonner'

import { useThemeStore } from '@/stores/theme-store'

/**
 * Sonner 薄封装：主题跟随应用（浅色 / 深色 / 跟随系统），
 * 颜色、圆角与阴影对齐 index.css 的 token。
 */
export function Toaster(props: ToasterProps) {
  const mode = useThemeStore((state) => state.mode)

  return (
    <Sonner
      theme={mode}
      className="toaster group"
      style={
        {
          '--normal-bg': 'var(--surface)',
          '--normal-text': 'var(--surface-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': '14px',
        } as React.CSSProperties
      }
      {...props}
    />
  )
}
