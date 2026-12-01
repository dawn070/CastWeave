import { X } from 'lucide-react'
import { useState } from 'react'

import { Input } from '@/components/ui/input'

interface AliasFieldProps {
  aliases: string[]
  onChange: (aliases: string[]) => void
  invalid?: boolean
}

/** 别名以标签形式维护，回车添加；去重与清洗在保存时统一处理 */
export function AliasField({ aliases, onChange, invalid }: AliasFieldProps) {
  const [value, setValue] = useState('')

  const addAlias = () => {
    const alias = value.trim()
    if (!alias) return
    const exists = aliases.some((item) => item.toLowerCase() === alias.toLowerCase())
    if (!exists) onChange([...aliases, alias])
    setValue('')
  }

  return (
    <div className="space-y-2">
      {aliases.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {aliases.map((alias, index) => (
            <span
              key={`${alias}-${index}`}
              className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-fill/60 py-1 pr-1 pl-2 text-xs"
            >
              {alias}
              <button
                type="button"
                aria-label={`移除别名 ${alias}`}
                onClick={() => onChange(aliases.filter((_, itemIndex) => itemIndex !== index))}
                className="flex size-4 items-center justify-center rounded-full text-muted-foreground hover:bg-fill-hover hover:text-foreground"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          addAlias()
        }}
        placeholder="输入别名后回车"
        aria-label="添加别名"
        aria-invalid={invalid || undefined}
      />
    </div>
  )
}
