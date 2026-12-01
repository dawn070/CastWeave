import type { ReactNode } from 'react'
import { round, type Displacement } from '../lib/storage'

export interface EngineStats {
  persons: number
  relations: number
  groups: number
  layoutMs?: number
  displacement?: Displacement
  source?: 'saved' | 'auto-layout' | 'manual' | 'incremental'
  note?: string
}

export function Toolbar(props: {
  onAutoLayout: () => void
  onAddPerson: () => void
  onReset: () => void
  canAdd: boolean
  busy?: boolean
  extra?: ReactNode
}) {
  return (
    <div className="toolbar">
      <button className="btn primary" onClick={props.onAutoLayout} disabled={props.busy}>
        重新自动布局
      </button>
      <button className="btn" onClick={props.onAddPerson} disabled={!props.canAdd || props.busy}>
        新增人物 + 跨群体关系
      </button>
      <button className="btn danger" onClick={props.onReset} disabled={props.busy}>
        清空本地坐标
      </button>
      <span className="spacer" />
      {props.extra}
      <span className="hint">拖动节点后刷新页面，坐标应从 localStorage 恢复</span>
    </div>
  )
}

export function StatusBar({ stats }: { stats: EngineStats }) {
  const { displacement } = stats
  return (
    <div className="statusbar">
      <span className="chip">人物 {stats.persons}</span>
      <span className="chip">关系 {stats.relations}</span>
      <span className="chip">群体 {stats.groups}</span>
      {stats.layoutMs !== undefined && <span className="chip">布局 {round(stats.layoutMs)} ms</span>}
      {stats.source && <span className="chip">坐标来源：{sourceLabel(stats.source)}</span>}
      {displacement && (
        <span className={displacement.max < 0.5 ? 'chip ok' : 'chip warn'}>
          新增后位移：{displacement.moved}/{displacement.compared} 个节点移动，最大 {round(displacement.max)} px
        </span>
      )}
      {stats.note && <span className="chip warn">{stats.note}</span>}
    </div>
  )
}

function sourceLabel(source: NonNullable<EngineStats['source']>): string {
  switch (source) {
    case 'saved':
      return '从 localStorage 恢复'
    case 'auto-layout':
      return '自动布局'
    case 'manual':
      return '手动拖动'
    case 'incremental':
      return '增量放置'
  }
}
