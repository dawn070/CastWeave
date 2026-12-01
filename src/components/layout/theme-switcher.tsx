import { Monitor, Moon, Sun } from 'lucide-react'

import { SegmentedControl } from '@/components/ui/segmented-control'
import { useThemeStore, type ThemeMode } from '@/stores/theme-store'

const OPTIONS = [
  { value: 'light' as ThemeMode, label: <Sun className="size-3.5" />, ariaLabel: '浅色模式' },
  { value: 'dark' as ThemeMode, label: <Moon className="size-3.5" />, ariaLabel: '深色模式' },
  {
    value: 'system' as ThemeMode,
    label: <Monitor className="size-3.5" />,
    ariaLabel: '跟随系统',
  },
]

/** 顶栏外观开关：浅色 / 深色 / 跟随系统，选择写入本机 localStorage */
export function ThemeSwitcher() {
  const mode = useThemeStore((state) => state.mode)
  const setMode = useThemeStore((state) => state.setMode)

  return (
    <SegmentedControl
      ariaLabel="外观主题"
      size="sm"
      options={OPTIONS}
      value={mode}
      onChange={setMode}
    />
  )
}
