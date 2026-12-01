import { cva } from 'class-variance-authority'

/** 与 Button 共享的样式函数；单独成文件以避免 fast-refresh 对「组件文件导出常量」的告警 */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] text-[13px] font-medium transition-[background-color,color,box-shadow,border-color,transform,filter] duration-150 ease-out outline-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary-solid text-primary-solid-foreground shadow-sm hover:brightness-110 active:brightness-95',
        outline: 'border border-border bg-card text-foreground hover:bg-fill active:bg-fill-hover',
        ghost: 'text-foreground hover:bg-fill active:bg-fill-hover',
        destructive:
          'bg-destructive-solid text-destructive-solid-foreground shadow-sm hover:brightness-110',
      },
      size: {
        default: 'h-9 px-3.5',
        sm: 'h-8 px-3 text-xs',
        icon: 'size-9',
        'icon-sm': 'size-8',
        'icon-xs': 'size-7',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)
