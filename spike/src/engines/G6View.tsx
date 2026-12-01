import { Graph, type EdgeData, type GraphData, type NodeData } from '@antv/g6'
import { useEffect, useRef, useState } from 'react'
import { StatusBar, Toolbar, type EngineStats } from '../components/Chrome'
import {
  addedPerson,
  addedRelation,
  groupColor,
  groups,
  parallelIndex,
  persons,
  relations,
  type Person,
  type Relation,
} from '../data'
import { clearPositions, loadPositions, measureDisplacement, savePositions, type Point } from '../lib/storage'

const STORAGE_KEY = 'g6'

// 实测：antv-dagre 在跨群体关系较多的图上会拉成 1400x200 的长条且耗时 4.5s；
// 改用 combo-combined + grid（群体 3 列、群体内 2 列），耗时与可读性都更好。
const LAYOUT = {
  type: 'combo-combined',
  comboSpacing: 90,
  comboPadding: 26,
  layout: (comboId: string | null) =>
    comboId
      ? { type: 'grid', cols: 2, condense: true, preventOverlap: true, nodeSize: [190, 96] as [number, number] }
      : { type: 'grid', cols: 3, condense: true, preventOverlap: true, nodeSize: [430, 270] as [number, number] },
}

/** 尺寸、圆角、标签字号等公共样式放在 graph 级 node.style，这里只区分群体颜色。 */
function nodeStyle(person: Person) {
  return {
    stroke: groupColor(person),
    labelText: person.name,
  }
}

function edgeStyle(relation: Relation, parallel = 0) {
  return {
    stroke: '#94a3b8',
    lineWidth: 1.4,
    endArrow: relation.directed,
    endArrowFill: '#475569',
    endArrowSize: 8,
    // 同一对人物的多条关系：用曲线偏移错开（G6 5.1.1 的 process-parallel-edges 在本场景会抛错）
    curveOffset: parallel === 0 ? 0 : (parallel % 2 === 1 ? 1 : -1) * (24 + Math.floor((parallel - 1) / 2) * 24),
    labelText: relation.type,
    labelFill: '#334155',
    labelFontSize: 10,
    labelBackground: true,
    labelBackgroundFill: '#ffffff',
    labelBackgroundRadius: 4,
    labelPadding: [1, 4],
  }
}

function buildData(
  personList: Person[],
  relationList: Relation[],
  saved?: Record<string, Point>,
): GraphData {
  const nodes: NodeData[] = personList.map((person) => {
    const position = saved?.[person.id]
    return {
      id: person.id,
      combo: person.groupIds[0],
      data: { person },
      style: {
        ...nodeStyle(person),
        ...(position ? { x: position.x, y: position.y } : {}),
      },
    }
  })

  const parallel = parallelIndex(relationList)
  const edges: EdgeData[] = relationList.map((relation) => ({
    id: relation.id,
    source: relation.sourceId,
    target: relation.targetId,
    data: { relation },
    style: edgeStyle(relation, parallel.get(relation.id)?.index ?? 0),
  }))

  const combos = groups.map((group) => ({
    id: group.id,
    data: { label: group.name },
    style: {
      labelText: group.name,
      labelPlacement: 'top' as const,
      labelFill: '#475569',
      labelFontSize: 11,
      labelFontWeight: 600,
      fill: '#f8fafc',
      stroke: '#94a3b8',
      lineDash: [4, 4],
      lineWidth: 1,
      padding: 22,
      radius: 12,
    },
  }))

  return { nodes, edges, combos }
}

function snapshot(graph: Graph): Record<string, Point> {
  const map: Record<string, Point> = {}
  for (const node of graph.getNodeData()) {
    const [x, y] = graph.getElementPosition(node.id)
    map[node.id] = { x, y }
  }
  return map
}

export default function G6View() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const graphRef = useRef<Graph | null>(null)
  const addedRef = useRef(false)
  const [added, setAdded] = useState(false)
  const [busy, setBusy] = useState(true)
  const [stats, setStats] = useState<EngineStats>({
    persons: persons.length,
    relations: relations.length,
    groups: groups.length,
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container || graphRef.current) return

    const saved = loadPositions(STORAGE_KEY)
    const hasSaved = Object.keys(saved).length > 0
    const graph = new Graph({
      container,
      data: buildData(persons, relations, hasSaved ? saved : undefined),
      autoFit: hasSaved ? undefined : 'view',
      padding: 30,
      // 关闭动画：入场渐变在切换标签页时不会结束，导致 render() 的 Promise 一直挂起
      animation: false,
      node: {
        type: 'rect',
        style: {
          size: [150, 54],
          radius: 9,
          fill: '#ffffff',
          lineWidth: 2,
          labelPlacement: 'center',
          labelFontSize: 12,
          labelFill: '#0f172a',
        },
      },
      edge: { type: 'quadratic' },
      combo: { type: 'rect' },
      layout: hasSaved ? undefined : LAYOUT,
      behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
    })
    graphRef.current = graph
    ;(window as unknown as Record<string, unknown>).__spikeG6 = graph
    // StrictMode 下首个实例会被销毁，它的 render 仍可能在进行，不能再更新状态
    let disposed = false

    const started = performance.now()
    // 以 afterrender 事件为准：render() 返回的 Promise 在该版本里不总会被 resolve
    graph.on('afterrender', () => {
      if (disposed) return
      setStats((current) => ({
        ...current,
        layoutMs: performance.now() - started,
        source: hasSaved ? 'saved' : 'auto-layout',
      }))
      setBusy(false)
      if (hasSaved) void graph.fitView()
    })
    void graph.render().catch((error: unknown) => {
      if (disposed) return
      ;(window as unknown as Record<string, unknown>).__spikeLastError =
        error instanceof Error ? error.stack : String(error)
      setStats((current) => ({ ...current, note: `渲染失败：${String(error)}` }))
      setBusy(false)
    })

    const persist = () => {
      savePositions(STORAGE_KEY, snapshot(graph))
      setStats((current) => ({ ...current, source: 'manual' }))
    }
    graph.on('node:dragend', persist)
    graph.on('combo:dragend', persist)

    return () => {
      disposed = true
      graph.destroy()
      graphRef.current = null
    }
  }, [])

  const handleAutoLayout = async () => {
    const graph = graphRef.current
    if (!graph) return
    setBusy(true)
    const started = performance.now()
    await graph.layout(LAYOUT)
    await graph.fitView()
    setStats((current) => ({
      ...current,
      layoutMs: performance.now() - started,
      source: 'auto-layout',
      displacement: undefined,
    }))
    setBusy(false)
  }

  const handleAdd = async () => {
    const graph = graphRef.current
    if (!graph || addedRef.current) return
    addedRef.current = true
    setAdded(true)
    const before = snapshot(graph)
    const [anchorX, anchorY] = graph.getElementPosition(addedRelation.targetId)

    try {
      graph.addNodeData([
        {
          id: addedPerson.id,
          data: { person: addedPerson },
          style: {
            ...nodeStyle(addedPerson),
            x: anchorX + 20,
            y: anchorY + 190,
          },
        },
      ])
      graph.addEdgeData([
        {
          id: addedRelation.id,
          source: addedRelation.sourceId,
          target: addedRelation.targetId,
          data: { relation: addedRelation },
          style: edgeStyle(addedRelation),
        },
      ])
      await graph.draw()

      setStats((current) => ({
        ...current,
        persons: current.persons + 1,
        relations: current.relations + 1,
        displacement: measureDisplacement(before, snapshot(graph)),
        source: 'incremental',
      }))
    } catch (error) {
      ;(window as unknown as Record<string, unknown>).__spikeAddError =
        error instanceof Error ? error.stack : String(error)
      setStats((current) => ({ ...current, note: `新增失败：${String(error)}` }))
    }
  }

  const handleReset = () => {
    clearPositions(STORAGE_KEY)
    window.location.reload()
  }

  return (
    <div className="workspace">
      <Toolbar
        onAutoLayout={() => void handleAutoLayout()}
        onAddPerson={() => void handleAdd()}
        onReset={handleReset}
        canAdd={!added}
        busy={busy}
        extra={<span className="hint">AntV G6 5.x · combo 分组 · combo-combined + grid</span>}
      />
      <div className="canvas-wrap">
        <div ref={containerRef} className="engine" />
      </div>
      <StatusBar stats={stats} />
    </div>
  )
}
