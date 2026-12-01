import cytoscape, { type Core, type ElementDefinition } from 'cytoscape'
import { useEffect, useRef, useState } from 'react'
import { StatusBar, Toolbar, type EngineStats } from '../components/Chrome'
import {
  addedPerson,
  addedRelation,
  groupColor,
  groups,
  persons,
  relations,
  ungroupedColor,
  type Person,
  type Relation,
} from '../data'
import { clusterLayout } from '../lib/cluster'
import { clearPositions, loadPositions, measureDisplacement, savePositions, type Point } from '../lib/storage'

const STORAGE_KEY = 'cytoscape'

const stylesheet = [
  {
    selector: 'node',
    style: {
      width: 150,
      height: 54,
      shape: 'round-rectangle',
      'background-color': '#ffffff',
      'border-width': 1,
      'border-color': '#cbd5e1',
      label: 'data(label)',
      'font-size': 11,
      color: '#0f172a',
      'text-valign': 'center',
      'text-halign': 'center',
      'text-wrap': 'wrap',
      'text-max-width': '128px',
      'line-height': 1.25,
      'overlay-opacity': 0,
    },
  },
  {
    selector: 'node.member',
    style: { 'border-width': 2, 'border-color': 'data(color)' },
  },
  {
    selector: 'node:selected',
    style: { 'border-width': 3, 'border-color': '#2563eb' },
  },
  {
    selector: ':parent',
    style: {
      'background-color': '#f1f5f9',
      'background-opacity': 1,
      'border-width': 1,
      'border-style': 'dashed',
      'border-color': '#94a3b8',
      label: 'data(label)',
      'text-valign': 'top',
      'text-halign': 'center',
      'text-margin-y': -12,
      'font-size': 11,
      'font-weight': 'bold',
      color: '#475569',
      padding: 22,
      'corner-radius': 12,
    },
  },
  {
    selector: 'edge',
    style: {
      width: 1.4,
      'line-color': '#94a3b8',
      'curve-style': 'bezier',
      'control-point-step-size': 34,
      'target-arrow-shape': 'data(arrow)',
      'target-arrow-color': '#475569',
      'arrow-scale': 0.9,
      label: 'data(label)',
      'font-size': 10,
      color: '#334155',
      'text-background-color': '#ffffff',
      'text-background-opacity': 1,
      'text-background-padding': '2px',
      'text-background-shape': 'roundrectangle',
    },
  },
  {
    selector: 'edge:selected',
    style: { width: 2.2, 'line-color': '#2563eb' },
  },
] as cytoscape.StylesheetJsonBlock[]

function buildElements(
  personList: Person[],
  relationList: Relation[],
  positions: Record<string, Point>,
): ElementDefinition[] {
  const elements: ElementDefinition[] = []
  for (const group of groups) {
    elements.push({ data: { id: group.id, label: group.name, kind: 'group' } })
  }
  for (const person of personList) {
    elements.push({
      data: {
        id: person.id,
        label: person.aliases.length > 0 ? `${person.name}\n${person.aliases.join('、')}` : person.name,
        color: groupColor(person),
        parent: person.groupIds[0],
        kind: 'person',
      },
      classes: person.groupIds.length > 0 ? 'member' : '',
      position: positions[person.id],
    })
  }
  for (const relation of relationList) {
    elements.push({
      data: {
        id: relation.id,
        source: relation.sourceId,
        target: relation.targetId,
        label: relation.type,
        arrow: relation.directed ? 'triangle' : 'none',
        kind: 'relation',
      },
    })
  }
  return elements
}

/** 内容比视口小时不要放大超过 100%，避免节点被拉得过大且留白不均。 */
function fitGraph(cy: Core): void {
  cy.fit(undefined, 40)
  if (cy.zoom() > 1) {
    cy.zoom(1)
    cy.center()
  }
}

function snapshot(cy: Core): Record<string, Point> {
  const map: Record<string, Point> = {}
  cy.nodes().forEach((node) => {
    const position = node.position()
    map[node.id()] = { x: position.x, y: position.y }
  })
  return map
}

export default function CytoscapeView() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const cyRef = useRef<Core | null>(null)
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
    if (!container || cyRef.current) return

    const saved = loadPositions(STORAGE_KEY)
    const layout = clusterLayout(groups, persons, relations)
    const positions: Record<string, Point> = { ...layout.positions, ...saved }

    const cy = cytoscape({
      container,
      elements: buildElements(persons, relations, positions),
      style: stylesheet,
      layout: { name: 'preset' },
      minZoom: 0.2,
      maxZoom: 2.5,
      wheelSensitivity: 0.25,
    })
    cyRef.current = cy

    cy.on('dragfree', 'node', () => {
      savePositions(STORAGE_KEY, snapshot(cy))
      setStats((current) => ({ ...current, source: 'manual' }))
    })

    fitGraph(cy)
    setStats((current) => ({
      ...current,
      layoutMs: layout.ms,
      source: Object.keys(saved).length > 0 ? 'saved' : 'auto-layout',
    }))
    setBusy(false)

    return () => {
      cy.destroy()
      cyRef.current = null
    }
  }, [])

  const handleAutoLayout = () => {
    const cy = cyRef.current
    if (!cy) return
    setBusy(true)
    const personList = addedRef.current ? [...persons, addedPerson] : persons
    const relationList = addedRef.current ? [...relations, addedRelation] : relations
    const layout = clusterLayout(groups, personList, relationList)
    cy.batch(() => {
      cy.nodes().forEach((node) => {
        const position = layout.positions[node.id()]
        if (position) node.position(position)
      })
    })
    fitGraph(cy)
    setStats((current) => ({
      ...current,
      layoutMs: layout.ms,
      source: 'auto-layout',
      displacement: undefined,
    }))
    setBusy(false)
  }

  const handleAdd = () => {
    const cy = cyRef.current
    if (!cy || addedRef.current) return
    const before = snapshot(cy)
    const anchor = cy.getElementById(addedRelation.targetId).position()
    const target = { x: anchor.x + 30, y: anchor.y + 180 }

    cy.add([
      {
        group: 'nodes',
        data: {
          id: addedPerson.id,
          label: addedPerson.name,
          color: ungroupedColor,
          kind: 'person',
        },
        position: target,
      },
      {
        group: 'edges',
        data: {
          id: addedRelation.id,
          source: addedRelation.sourceId,
          target: addedRelation.targetId,
          label: addedRelation.type,
          arrow: 'none',
          kind: 'relation',
        },
      },
    ])
    addedRef.current = true
    setAdded(true)
    setStats((current) => ({
      ...current,
      persons: current.persons + 1,
      relations: current.relations + 1,
    }))
    window.setTimeout(() => {
      const after = snapshot(cy)
      setStats((current) => ({
        ...current,
        displacement: measureDisplacement(before, after),
        source: 'incremental',
      }))
    }, 0)
  }

  const handleReset = () => {
    clearPositions(STORAGE_KEY)
    window.location.reload()
  }

  const handleDragStop = () => {
    const cy = cyRef.current
    if (cy) savePositions(STORAGE_KEY, snapshot(cy))
  }

  return (
    <div className="workspace">
      <Toolbar
        onAutoLayout={handleAutoLayout}
        onAddPerson={handleAdd}
        onReset={handleReset}
        canAdd={!added}
        busy={busy}
        extra={<span className="hint">Cytoscape.js 3.x · compound 分组 · 两阶段 fcose</span>}
      />
      <div className="canvas-wrap">
        <div ref={containerRef} className="engine" onPointerUp={handleDragStop} />
      </div>
      <StatusBar stats={stats} />
    </div>
  )
}
