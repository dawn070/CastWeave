import type { ReactNode } from 'react'

export function Section({
  title,
  extra,
  children,
}: {
  title: string
  extra?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold tracking-[0.02em] text-muted-foreground">
          {title}
        </h3>
        {extra}
      </div>
      {children}
    </section>
  )
}

export function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card/60 px-3 py-2.5">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-xl leading-7 font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
