import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeTypes,
  type EdgeTypes,
  type ReactFlowInstance,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { StatusBar, Toolbar, type EngineStats } from '../components/Chrome'
import {
  addedPerson,
  addedRelation,
  groups,
  parallelIndex,
  persons,
  relations,
  type Person,
  type Relation,
} from '../data'
import { layoutWithElk, type LayoutResult } from '../lib/elk'
import { clearPositions, loadPositions, measureDisplacement, savePositions, type Point } from '../lib/storage'
import GroupNode, { type GroupNodeData } from './reactflow/GroupNode'
import PersonNode, { type PersonNodeData } from './reactflow/PersonNode'
import RelationEdge, { type RelationEdgeData } from './reactflow/RelationEdge'

const STORAGE_KEY = 'reactflow'

const nodeTypes = { person: PersonNode, familyGroup: GroupNode } as unknown as NodeTypes
const edgeTypes = { relation: RelationEdge } as unknown as EdgeTypes

type SpikeNode = Node<PersonNodeData | GroupNodeData>

function buildEdges(list: Relation[]): Edge<RelationEdgeData>[] {
  const parallel = parallelIndex(list)
  return list.map((relation) => {
    const meta = parallel.get(relation.id) ?? { index: 0, total: 1 }
    return {
      id: relation.id,
      source: relation.sourceId,
      target: relation.targetId,
      type: 'relation',
      data: { label: relation.type, directed: relation.directed, parallel: meta.index },
      markerEnd: relation.directed
        ? { type: MarkerType.ArrowClosed, width: 16, height: 16, color: '#475569' }
        : undefined,
    }
  })
}

function buildNodes(
  personList: Person[],
  layout: LayoutResult,
  saved: Record<string, Point>,
): SpikeNode[] {
  const groupNodes: SpikeNode[] = layout.groups.map((box) => ({
    id: box.id,
    type: 'familyGroup',
    position: saved[box.id] ?? { x: box.x, y: box.y },
    data: { name: box.name },
    style: { width: box.width, height: box.height },
    draggable: false,
    selectable: false,
    zIndex: 0,
  }))

  const personNodes: SpikeNode[] = personList.map((person) => {
    const parentId = person.groupIds[0]
    return {
      id: person.id,
      type: 'person',
      position: saved[person.id] ?? layout.persons[person.id] ?? { x: 0, y: 0 },
      data: { person },
      parentId,
      zIndex: 2,
    }
  })

  return [...groupNodes, ...personNodes]
}

function absolutePosition(nodes: SpikeNode[], node: SpikeNode): Point {
  if (!node.parentId) return node.position
  const parent = nodes.find((item) => item.id === node.parentId)
  return { x: node.position.x + (parent?.position.x ?? 0), y: node.position.y + (parent?.position.y ?? 0) }
}

export default function ReactFlowView() {
  const [nodes, setNodes, onNodesChange] = useNodesState<SpikeNode>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<RelationEdgeData>>([])
  const [stats, setStats] = useState<EngineStats>({
    persons: persons.length,
    relations: relations.length,
    groups: groups.length,
  })
  const [busy, setBusy] = useState(true)
  const [added, setAdded] = useState(false)
  const [personList, setPersonList] = useState<Person[]>(persons)
  const flowRef = useRef<ReactFlowInstance<SpikeNode, Edge<RelationEdgeData>> | null>(null)
  const started = useRef(false)
  const pendingBefore = useRef<Record<string, Point> | null>(null)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      const saved = loadPositions(STORAGE_KEY)
      const layout = await layoutWithElk(groups, persons, relations)
      ;(window as unknown as Record<string, unknown>).__novelmapSpike = layout
      setNodes(buildNodes(persons, layout, saved))
      setEdges(buildEdges(relations))
      setStats((current) => ({
        ...current,
        layoutMs: layout.ms,
        source: Object.keys(saved).length > 0 ? 'saved' : 'auto-layout',
      }))
      setBusy(false)
      window.setTimeout(() => flowRef.current?.fitView({ padding: 0.18, duration: 0 }), 60)
    })()
  }, [setEdges, setNodes])

  const handleAutoLayout = useCallback(async () => {
    setBusy(true)
    const relationList = added ? [...relations, addedRelation] : relations
    const layout = await layoutWithElk(groups, personList, relationList)
    setNodes((current) => {
      const next = buildNodes(personList, layout, {})
      // 保留新增节点，布局结果里已经包含它
      void current
      return next
    })
    setStats((current) => ({ ...current, layoutMs: layout.ms, source: 'auto-layout', displacement: undefined }))
    setBusy(false)
    window.setTimeout(() => flowRef.current?.fitView({ padding: 0.18, duration: 350 }), 60)
  }, [added, personList, setNodes])

  const handleAdd = useCallback(() => {
    if (added) return
    const before: Record<string, Point> = {}
    for (const node of nodes) before[node.id] = { ...node.position }

    const anchor = nodes.find((node) => node.id === addedRelation.targetId)
    const anchorPosition = anchor ? absolutePosition(nodes, anchor) : { x: 0, y: 0 }

    pendingBefore.current = before
    setPersonList((current) => [...current, addedPerson])
    setNodes((current) => [
      ...current,
      {
        id: addedPerson.id,
        type: 'person',
        position: { x: anchorPosition.x + 30, y: anchorPosition.y + 170 },
        data: { person: addedPerson },
        zIndex: 2,
      },
    ])
    setEdges(buildEdges([...relations, addedRelation]))
    setAdded(true)
    setStats((current) => ({
      ...current,
      persons: current.persons + 1,
      relations: current.relations + 1,
    }))
  }, [added, nodes, setEdges, setNodes])

  const handleDragStop = useCallback((_event: unknown, _node: SpikeNode, dragged: SpikeNode[]) => {
    // 拖动结束时 store 里的位置可能还没提交，以回调给出的最终坐标为准
    const finalPositions = new Map(dragged.map((node) => [node.id, node.position]))
    const saved: Record<string, Point> = {}
    for (const node of flowRef.current?.getNodes() ?? []) {
      saved[node.id] = finalPositions.get(node.id) ?? node.position
    }
    savePositions(STORAGE_KEY, saved)
    setStats((current) => ({ ...current, source: 'manual' }))
  }, [])

  const handleReset = useCallback(() => {
    clearPositions(STORAGE_KEY)
    window.location.reload()
  }, [])

  // 新增节点后测量原有节点位移（相对父节点坐标）
  useEffect(() => {
    const before = pendingBefore.current
    if (!before) return
    pendingBefore.current = null
    const after: Record<string, Point> = {}
    for (const node of nodes) after[node.id] = node.position
    setStats((current) => ({
      ...current,
      displacement: measureDisplacement(before, after),
      source: 'incremental',
    }))
  }, [nodes])

  return (
    <div className="workspace">
      <Toolbar
        onAutoLayout={() => void handleAutoLayout()}
        onAddPerson={handleAdd}
        onReset={handleReset}
        canAdd={!added}
        busy={busy}
        extra={<span className="hint">React Flow 13.x · ELK stress · 群体为父节点</span>}
      />
      <div className="canvas-wrap">
        <ReactFlow<SpikeNode, Edge<RelationEdgeData>>
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={handleDragStop}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onInit={(instance) => {
            flowRef.current = instance
          }}
          fitView
          minZoom={0.2}
          proOptions={{ hideAttribution: false }}
        >
          <Background gap={22} size={1} color="#e2e8f0" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <StatusBar stats={stats} />
    </div>
  )
}
