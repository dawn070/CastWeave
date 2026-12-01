/**
 * 应用字标图形：圆角方形底 + 三个人物节点与连线。
 * 与 public/favicon.svg、public/castweave-mark.svg 同一造型，仅尺寸不同。
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" role="img" aria-label="CastWeave" className={className}>
      <defs>
        <linearGradient id="nm-brand-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4da3ff" />
          <stop offset="100%" stopColor="#0066cc" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#nm-brand-gradient)" />
      <g stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" opacity="0.92">
        <path d="M10.5 11.5 L21.5 9.8" />
        <path d="M10.5 11.5 L16 21" />
        <path d="M21.5 9.8 L16 21" />
      </g>
      <g fill="#ffffff">
        <circle cx="10.5" cy="11.5" r="2.4" />
        <circle cx="21.5" cy="9.8" r="2.4" />
        <circle cx="16" cy="21" r="2.4" />
      </g>
    </svg>
  )
}
