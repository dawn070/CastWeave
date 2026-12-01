import { Badge } from '@/components/ui/badge'
import { resolveGroupColor } from '@/lib/group-palette'
import { cn } from '@/lib/utils'
import { useThemeStore } from '@/stores/theme-store'
import type { Group } from '@/types/models'

interface GroupMembershipFieldProps {
  groups: Group[]
  /** 顺序即优先级，第一个是主群体 */
  groupIds: string[]
  onChange: (groupIds: string[]) => void
}

export function GroupMembershipField({ groups, groupIds, onChange }: GroupMembershipFieldProps) {
  const theme = useThemeStore((state) => state.resolved)

  if (groups.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
        还没有群体。先在左栏「群体」处新建，再回来关联。
      </p>
    )
  }

  const toggle = (groupId: string) => {
    if (groupIds.includes(groupId)) {
      onChange(groupIds.filter((id) => id !== groupId))
    } else {
      onChange([...groupIds, groupId])
    }
  }

  return (
    <div className="space-y-1.5">
      {groups.map((group) => {
        const index = groupIds.indexOf(group.id)
        const checked = index >= 0
        return (
          <div
            key={group.id}
            className={cn(
              'flex items-center gap-2 rounded-[10px] border border-transparent bg-fill/60 px-2 py-1.5 transition-colors',
              checked && 'border-primary/25 bg-primary/10',
            )}
          >
            <input
              id={`membership-${group.id}`}
              type="checkbox"
              checked={checked}
              onChange={() => toggle(group.id)}
              className="size-3.5 shrink-0 accent-primary"
            />
            <label
              htmlFor={`membership-${group.id}`}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-[13px]"
            >
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: resolveGroupColor(group.color, theme) }}
                aria-hidden="true"
              />
              <span className="truncate">{group.name}</span>
            </label>
            {index === 0 && (
              <Badge variant="outline" className="shrink-0">
                主群体
              </Badge>
            )}
            {index > 0 && (
              <button
                type="button"
                onClick={() => onChange([group.id, ...groupIds.filter((id) => id !== group.id)])}
                className="shrink-0 text-xs text-primary hover:underline"
              >
                设为主群体
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
