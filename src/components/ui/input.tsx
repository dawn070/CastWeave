import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

/** iOS 风格填充输入框：无描边、浅灰底，聚焦时提亮并出现柔和光环 */
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'flex h-9 w-full rounded-[10px] border border-transparent bg-fill px-3 py-1 text-[13.5px] transition-[background-color,box-shadow] duration-150 outline-none placeholder:text-muted-foreground/80 focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive/40',
        className,
      )}
      {...props}
    />
  )
}
