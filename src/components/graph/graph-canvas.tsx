import {
  Background,
  BackgroundVariant,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  type Connection,
  type Edge,
  type EdgeTypes,
  type Node,
  type NodeTypes,
  type OnNodesChange,
  type Viewport,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { CircleHelp, Loader2, Maximize2, Minus, Network, Plus, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { toast } from 'sonner'

import { GroupRegionNode, type GroupRegionData } from '@/components/graph/group-region-node'
import { GraphExportActions } from '@/components/graph/graph-export-actions'
import { PersonNode, type PersonNodeData } from '@/components/graph/person-node'
import { RelationEdge, type RelationEdgeData } from '@/components/graph/relation-edge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SAMPLE_PROJECT_ID } from '@/data/mock-data'
import { autoLayout } from '@/lib/auto-layout'
import { resolveGroupColor, UNGROUPED_COLOR } from '@/lib/group-palette'
import {
  boundsOfRects,
  COLLAPSED_GROUP_HEIGHT,
  COLLAPSED_GROUP_WIDTH,
  GRAPH_NODE_HEIGHT,
  GRAPH_NODE_WIDTH,
  groupBoxFor,
  hiddenPersonIds,
  isCrossGroupRelation,
  layoutPositions,
  personRect,
  primaryGroupOf,
  relationEndpoints,
  relationLabelBoxes,
  type Point,
  type Rect,
} from '@/lib/graph-layout'
import { matchesPerson } from '@/lib/person-query'
import { selectedPersonIds } from '@/lib/selection'
import { edgeOffsets } from '@/lib/relations'
import { useProjectStore } from '@/stores/project-store'
import { useThemeStore } from '@/stores/theme-store'
import { useUiStore } from '@/stores/ui-store'

const nodeTypes = { person: PersonNode, groupRegion: GroupRegionNode } as unknown as NodeTypes
// 自定义边/节点在模块级注册；单独修改 relation-edge 时，需要重载本模块才能拿到新组件
const edgeTypes = { relation: RelationEdge } as unknown as EdgeTypes

const FIT_PADDING = 32
/** 右侧浮动 inspector 占用的宽度（320 + 左右各 12 的留白） */
const INSPECTOR_INSET = 344
const MAX_FIT_ZOOM = 1.1
const MIN_ZOOM = 0.15
const MAX_ZOOM = 2
/** 有向关系的箭头尺寸（屏幕像素）；过大会盖住节点边框 */
const ARROW_SIZE = 11

/** 箭头 marker 需要具体颜色值，与 CSS token 保持一致 */
const ARROW_COLORS = {
  light: { edge: '#a2a7b2', strong: '#6f7582' },
  dark: { edge: '#5c5c64', strong: '#93939b' },
}

/**
 * 关系画布（阶段 6：Freeform 风）。
 *
 * 布局：簇内 ELK stress + 簇间打包（auto-layout.ts），只在首次进入与用户点
 * 「重新自动布局」时执行；数据增删改只动自己的节点，不会触发全图重排。
 * 拖动：坐标写入 project-store 的 NodeLayout，松手时 pinned = true。
 * 群体区域：由成员包围盒推导；折叠时成员隐藏、区域变成可点击卡片。
 * 界面：画布占满窗口，操作入口是底部浮动工具栏；右侧让出浮动 inspector 的空间。
 */
export function GraphCanvas() {
  return (
    <ReactFlowProvider>
      <GraphCanvasInner />
    </ReactFlowProvider>
  )
}

function GraphCanvasInner() {
  const projectId = useProjectStore((state) => state.project.id)
  const persons = useProjectStore((state) => state.persons)
  const groups = useProjectStore((state) => state.groups)
  const relations = useProjectStore((state) => state.relations)
  const layouts = useProjectStore((state) => state.layouts)
  const moveNode = useProjectStore((state) => state.moveNode)
  const commitNodeDrag = useProjectStore((state) => state.commitNodeDrag)
  const moveNodesBy = useProjectStore((state) => state.moveNodesBy)
  const commitNodesDrag = useProjectStore((state) => state.commitNodesDrag)
  const theme = useThemeStore((state) => state.resolved)

  const selection = useUiStore((state) => state.selection)
  const additionalSelection = useUiStore((state) => state.additionalSelection)
  const togglePersonSelection = useUiStore((state) => state.togglePersonSelection)
  const searchQuery = useUiStore((state) => state.searchQuery)
  const collapsedGroupIds = useUiStore((state) => state.collapsedGroupIds)
  const focusRequest = useUiStore((state) => state.focusRequest)
  const viewportEpoch = useUiStore((state) => state.viewportEpoch)
  const setViewportState = useUiStore((state) => state.setViewportState)
  const selectPerson = useUiStore((state) => state.selectPerson)
  const selectRelation = useUiStore((state) => state.selectRelation)
  const clearSelection = useUiStore((state) => state.clearSelection)
  const openRelationCreate = useUiStore((state) => state.openRelationCreate)

  const { setViewport, setCenter, zoomIn, zoomOut, zoomTo } = useReactFlow()
  const { zoom } = useViewport()

  const containerRef = useRef<HTMLDivElement>(null)
  const [layouting, setLayouting] = useState(false)
  const runningLayout = useRef(false)
  const layoutRequested = useRef(false)
  /** 已请求过首次布局的项目；切换项目后允许为没有坐标的新项目再布局一次 */
  const layoutProjectId = useRef<string | null>(null)
  /** 已经应用过视口的 viewportEpoch；-1 表示还没应用过 */
  const appliedEpoch = useRef(-1)

  const positions = useMemo(() => layoutPositions(layouts), [layouts])
  const personById = useMemo(() => new Map(persons.map((person) => [person.id, person])), [persons])
  const groupById = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups])
  const collapsedSet = useMemo(() => new Set(collapsedGroupIds), [collapsedGroupIds])
  const hidden = useMemo(
    () => hiddenPersonIds(persons, collapsedGroupIds),
    [persons, collapsedGroupIds],
  )

  /** 群体区域由成员坐标推导；折叠不会清除成员坐标，展开可原位恢复 */
  const groupBoxes = useMemo(() => {
    const boxes = new Map<string, Rect>()
    for (const group of groups) {
      const points = persons.flatMap((person) => {
        if (primaryGroupOf(person) !== group.id) return []
        const point = positions.get(person.id)
        return point ? [point] : []
      })
      const box = groupBoxFor(points)
      if (box) boxes.set(group.id, box)
    }
    return boxes
  }, [groups, persons, positions])

  const regionRect = useCallback(
    (groupId: string, box: Rect): Rect =>
      collapsedSet.has(groupId)
        ? { x: box.x, y: box.y, width: COLLAPSED_GROUP_WIDTH, height: COLLAPSED_GROUP_HEIGHT }
        : box,
    [collapsedSet],
  )

  const canvasRects = useMemo(() => {
    const rects: Rect[] = []
    for (const [groupId, box] of groupBoxes) rects.push(regionRect(groupId, box))
    for (const person of persons) {
      if (hidden.has(person.id)) continue
      const point = positions.get(person.id)
      if (point) rects.push(personRect(point))
    }
    return rects
  }, [groupBoxes, regionRect, persons, hidden, positions])

  /**
   * 适应视图：右侧给浮动 inspector 让出空间，视觉中心落在可见画布内。
   */
  const computeViewport = useCallback((rects: Rect[]): Viewport | null => {
    const element = containerRef.current
    const bounds = boundsOfRects(rects)
    if (!element || !bounds) return null
    const { width, height } = element.getBoundingClientRect()
    if (width <= 0 || height <= 0) return null
    const availableWidth = Math.max(width - FIT_PADDING - INSPECTOR_INSET, 120)
    const availableHeight = Math.max(height - FIT_PADDING * 2, 120)
    const zoom = Math.max(
      MIN_ZOOM,
      Math.min(
        availableWidth / Math.max(bounds.width, 1),
        availableHeight / Math.max(bounds.height, 1),
        MAX_FIT_ZOOM,
      ),
    )
    return {
      x: FIT_PADDING + (availableWidth - bounds.width * zoom) / 2 - bounds.x * zoom,
      y: FIT_PADDING + (availableHeight - bounds.height * zoom) / 2 - bounds.y * zoom,
      zoom,
    }
  }, [])

  const fitToRects = useCallback(
    (rects: Rect[], duration = 0) => {
      const viewport = computeViewport(rects)
      if (!viewport) return
      void setViewport(viewport, { duration })
    },
    [computeViewport, setViewport],
  )

  const runLayout = useCallback(
    async (mode: 'initial' | 'user') => {
      if (runningLayout.current) return
      runningLayout.current = true
      // 用户主动重新布局可撤销；首次布局是初始化，不进入历史
      if (mode === 'user') useProjectStore.getState().beginHistory()
      try {
        const state = useProjectStore.getState()
        const pinned = new Map<string, Point>(
          state.layouts
            .filter((layout) => layout.pinned)
            .map((layout) => [layout.personId, { x: layout.x, y: layout.y }]),
        )
        const result = await autoLayout({
          persons: state.persons,
          groups: state.groups,
          relations: state.relations,
          pinned,
        })
        state.applyLayouts(
          state.persons.map((person) => {
            const point = result.positions.get(person.id) ?? { x: 0, y: 0 }
            const previous = state.layouts.find((layout) => layout.personId === person.id)
            return {
              personId: person.id,
              projectId: person.projectId,
              x: point.x,
              y: point.y,
              pinned: previous?.pinned ?? false,
            }
          }),
          // 首次布局不算用户改动，不刷新「更新于」
          { touch: mode === 'user' },
        )
        if (mode === 'user') useProjectStore.getState().commitHistory()

        if (mode === 'user') {
          const ui = useUiStore.getState()
          const hiddenIds = hiddenPersonIds(state.persons, ui.collapsedGroupIds)
          const rects: Rect[] = []
          for (const [groupId, box] of result.groupBoxes) {
            rects.push(
              ui.collapsedGroupIds.includes(groupId)
                ? {
                    x: box.x,
                    y: box.y,
                    width: COLLAPSED_GROUP_WIDTH,
                    height: COLLAPSED_GROUP_HEIGHT,
                  }
                : box,
            )
          }
          for (const [personId, point] of result.positions) {
            if (!hiddenIds.has(personId)) rects.push(personRect(point))
          }
          fitToRects(rects, 200)
          toast.success(
            pinned.size > 0 ? `已重新布局，保留 ${pinned.size} 个手动位置` : '已重新布局',
          )
        }
      } catch (error) {
        // 布局失败不改动现有坐标，允许用户再点一次
        layoutRequested.current = false
        if (mode === 'user') useProjectStore.getState().cancelHistory()
        toast.error(`自动布局失败：${error instanceof Error ? error.message : '未知错误'}`)
      } finally {
        runningLayout.current = false
      }
    },
    [fitToRects],
  )

  const handleRelayout = useCallback(async () => {
    if (runningLayout.current) return
    setLayouting(true)
    try {
      await runLayout('user')
    } finally {
      setLayouting(false)
    }
  }, [runLayout])

  const layoutReady = persons.length > 0 && persons.every((person) => positions.has(person.id))

  // 切换项目后重置「已请求布局」标记：新项目可能没有任何坐标，需要重新布局
  useEffect(() => {
    if (layoutProjectId.current === projectId) return
    layoutProjectId.current = projectId
    layoutRequested.current = false
  }, [projectId])

  // 首次进入：没有任何坐标时做一次全量布局；每个项目只做一次，失败可重试
  useEffect(() => {
    if (layoutRequested.current) return
    if (persons.length === 0) return
    if (persons.every((person) => positions.has(person.id))) return
    layoutRequested.current = true
    void runLayout('initial')
  }, [persons, positions, runLayout])

  /**
   * 初始化或重挂载后应用视口：优先还原保存的视口，否则按内容适应视图。
   * 必须由 onInit 触发 —— 初始化前调用 setViewport 会被 React Flow 忽略。
   * 画布在「正在布局」时被卸载，重新挂载会再次触发 onInit，因此导入新项目后也能正确适应。
   */
  const applyInitialViewport = useCallback(() => {
    appliedEpoch.current = useUiStore.getState().viewportEpoch
    const saved = useUiStore.getState().viewport
    if (saved) void setViewport(saved)
    else fitToRects(canvasRects)
  }, [canvasRects, fitToRects, setViewport])

  // 项目被整体替换（导入、恢复）但画布没有重挂载时，也要重新应用一次视口
  useEffect(() => {
    if (!layoutReady) return
    if (appliedEpoch.current === viewportEpoch) return
    appliedEpoch.current = viewportEpoch
    const saved = useUiStore.getState().viewport
    if (saved) void setViewport(saved)
    else fitToRects(canvasRects)
  }, [layoutReady, viewportEpoch, canvasRects, fitToRects, setViewport])

  // 搜索定位：把视口移到人物中心，并展开被折叠的群体
  useEffect(() => {
    if (!focusRequest) return
    const state = useProjectStore.getState()
    const person = state.persons.find((item) => item.id === focusRequest.personId)
    const layout = state.layouts.find((item) => item.personId === focusRequest.personId)
    if (!person || !layout) return
    const primary = primaryGroupOf(person)
    const ui = useUiStore.getState()
    if (primary !== null && ui.collapsedGroupIds.includes(primary)) ui.expandGroup(primary)
    void setCenter(layout.x + GRAPH_NODE_WIDTH / 2, layout.y + GRAPH_NODE_HEIGHT / 2, {
      zoom: 1.15,
      duration: 300,
    })
  }, [focusRequest, setCenter])

  /** 当前选中的全部项（主选中在前）；多选只用于画布高亮与拖动，右栏仍显示主选中 */
  const selectedItems = useMemo(
    () => [selection, ...additionalSelection].filter((item) => item !== null),
    [selection, additionalSelection],
  )
  const selectedPersonSet = useMemo(
    () => new Set(selectedItems.filter((item) => item.type === 'person').map((item) => item.id)),
    [selectedItems],
  )
  const selectedGroupSet = useMemo(
    () => new Set(selectedItems.filter((item) => item.type === 'group').map((item) => item.id)),
    [selectedItems],
  )

  const searching = searchQuery.trim().length > 0
  const matchedIds = useMemo(() => {
    if (!searching) return new Set<string>()
    return new Set(
      persons.filter((person) => matchesPerson(person, searchQuery)).map((person) => person.id),
    )
  }, [persons, searchQuery, searching])

  const regionNodes = useMemo<Node<GroupRegionData>[]>(() => {
    const nodes: Node<GroupRegionData>[] = []
    for (const group of groups) {
      const box = groupBoxes.get(group.id)
      if (!box) continue
      const collapsed = collapsedSet.has(group.id)
      const width = collapsed ? COLLAPSED_GROUP_WIDTH : box.width
      const height = collapsed ? COLLAPSED_GROUP_HEIGHT : box.height
      const memberIds = persons
        .filter((person) => primaryGroupOf(person) === group.id)
        .map((person) => person.id)

      nodes.push({
        id: `group:${group.id}`,
        type: 'groupRegion',
        position: { x: box.x, y: box.y },
        width,
        height,
        measured: { width, height },
        // 展开态区域不接收指针事件：画布平移、点空白清除选中都不受影响
        style: { width, height, zIndex: 0, pointerEvents: collapsed ? 'auto' : 'none' },
        draggable: false,
        selectable: false,
        focusable: false,
        deletable: false,
        data: {
          groupId: group.id,
          name: group.name,
          color: resolveGroupColor(group.color, theme),
          memberCount: memberIds.length,
          collapsed,
          selected: selectedGroupSet.has(group.id),
          highlighted:
            collapsed && searching && memberIds.some((personId) => matchedIds.has(personId)),
        },
      })
    }
    return nodes
  }, [groups, groupBoxes, persons, collapsedSet, searching, matchedIds, selectedGroupSet, theme])

  const personNodes = useMemo<Node<PersonNodeData>[]>(() => {
    const nodes: Node<PersonNodeData>[] = []
    for (const person of persons) {
      if (hidden.has(person.id)) continue
      const point = positions.get(person.id)
      if (!point) continue
      const primaryGroup = person.groupIds[0] ? groupById.get(person.groupIds[0]) : undefined

      nodes.push({
        id: person.id,
        type: 'person',
        position: point,
        width: GRAPH_NODE_WIDTH,
        height: GRAPH_NODE_HEIGHT,
        measured: { width: GRAPH_NODE_WIDTH, height: GRAPH_NODE_HEIGHT },
        style: { width: GRAPH_NODE_WIDTH, height: GRAPH_NODE_HEIGHT, zIndex: 1 },
        // 自定义节点固定尺寸，显式给出 Handle 位置，避免依赖 DOM 的异步测量
        handles: [
          {
            type: 'target',
            position: Position.Left,
            x: -5,
            y: GRAPH_NODE_HEIGHT / 2 - 5,
            width: 10,
            height: 10,
          },
          {
            type: 'source',
            position: Position.Right,
            x: GRAPH_NODE_WIDTH - 5,
            y: GRAPH_NODE_HEIGHT / 2 - 5,
            width: 10,
            height: 10,
          },
        ],
        data: {
          name: person.name,
          gender: person.gender,
          groupName: primaryGroup?.name ?? null,
          color: resolveGroupColor(primaryGroup?.color ?? UNGROUPED_COLOR, theme),
          aliases: person.aliases,
          selected: selectedPersonSet.has(person.id),
          highlighted: searching && matchedIds.has(person.id),
          dimmed: searching && !matchedIds.has(person.id),
        },
      })
    }
    return nodes
  }, [persons, hidden, positions, groupById, searching, matchedIds, selectedPersonSet, theme])

  const edges = useMemo<Edge<RelationEdgeData>[]>(() => {
    const offsets = edgeOffsets(relations)
    const visible = relations.filter(
      (relation) => !hidden.has(relation.sourceId) && !hidden.has(relation.targetId),
    )
    // 跨群体边排在后面绘制，叠在群体内边之上，避免被其他连线盖住
    const ordered = [...visible].sort(
      (first, second) =>
        Number(isCrossGroupRelation(first, personById)) -
        Number(isCrossGroupRelation(second, personById)),
    )

    const obstacles = persons
      .filter((person) => !hidden.has(person.id))
      .flatMap((person) => {
        const point = positions.get(person.id)
        return point ? [personRect(point)] : []
      })

    // 逐条放置标签：已放下的标签也作为障碍，避免平行关系的标签互相重叠
    const labels = relationLabelBoxes(ordered, positions, offsets, obstacles)
    const arrowColors = ARROW_COLORS[theme]

    const result: Edge<RelationEdgeData>[] = []
    for (const relation of ordered) {
      const sourcePoint = positions.get(relation.sourceId)
      const targetPoint = positions.get(relation.targetId)
      if (!sourcePoint || !targetPoint) continue
      const crossGroup = isCrossGroupRelation(relation, personById)
      const label = labels.get(relation.id) ?? null
      const offset = offsets.get(relation.id) ?? 0
      const endpoints = relationEndpoints(sourcePoint, targetPoint, offset)
      result.push({
        id: relation.id,
        source: relation.sourceId,
        target: relation.targetId,
        type: 'relation',
        data: {
          label: relation.type,
          directed: relation.directed,
          offset,
          sourcePoint: endpoints.source,
          targetPoint: endpoints.target,
          controlPoint: endpoints.control,
          labelX: label ? label.x + label.width / 2 : 0,
          labelY: label ? label.y + label.height / 2 : 0,
          crossGroup,
          notes: relation.notes,
        },
        markerEnd: relation.directed
          ? {
              type: MarkerType.ArrowClosed,
              width: ARROW_SIZE,
              height: ARROW_SIZE,
              color: crossGroup ? arrowColors.strong : arrowColors.edge,
            }
          : undefined,
        selected: selection?.type === 'relation' && selection.id === relation.id,
      })
    }
    return result
  }, [relations, positions, persons, hidden, personById, selection, theme])

  const canvasNodes = useMemo<Node[]>(
    () => [...regionNodes, ...personNodes],
    [regionNodes, personNodes],
  )

  /**
   * 受控节点必须提供 onNodesChange 才能拖动，但坐标写入由 onNodeDrag /
   * onNodeDragStop 负责：那样「拖动中写坐标、松手置 pinned」的分工更明确，
   * 也不会把点击误判成拖动。
   */
  const handleNodesChange = useCallback<OnNodesChange>(() => {}, [])

  /**
   * 多选拖动：拖动集合 = 当前选中展开的人物 ∪ 被拖动的人物。
   * 被拖动的那个人由 React Flow 自己移动，其余选中人物跟着走同样位移 ——
   * 不能把被拖动者也交给 store 写坐标，否则会和 React Flow 的拖拽状态互相覆盖。
   */
  const dragIds = useRef<string[]>([])
  const dragOthers = useRef<string[]>([])
  const dragLast = useRef<{ x: number; y: number } | null>(null)

  const handleNodeDragStart = useCallback(
    (_event: unknown, node: Node) => {
      if (!personById.has(node.id)) return
      useProjectStore.getState().beginHistory()
      const state = useProjectStore.getState()
      const ui = useUiStore.getState()
      const targets = new Set(
        selectedPersonIds([ui.selection, ...ui.additionalSelection], state.persons),
      )
      targets.add(node.id)
      dragIds.current = [...targets]
      dragOthers.current = [...targets].filter((id) => id !== node.id)
      dragLast.current = { x: node.position.x, y: node.position.y }
    },
    [personById],
  )

  const handleNodeDrag = useCallback(
    (_event: unknown, node: Node) => {
      if (!personById.has(node.id)) return
      const others = dragOthers.current
      const last = dragLast.current

      if (others.length > 0 && last) {
        const dx = node.position.x - last.x
        const dy = node.position.y - last.y
        if (dx !== 0 || dy !== 0) moveNodesBy(others, dx, dy)
      }
      dragLast.current = { x: node.position.x, y: node.position.y }
      moveNode(node.id, node.position.x, node.position.y)
    },
    [personById, moveNode, moveNodesBy],
  )

  const handleNodeDragStop = useCallback(
    (_event: unknown, node: Node) => {
      if (!personById.has(node.id)) return
      const others = dragOthers.current
      dragIds.current = []
      dragOthers.current = []
      dragLast.current = null

      moveNode(node.id, node.position.x, node.position.y)
      commitNodeDrag(node.id, node.position.x, node.position.y)
      if (others.length > 0) commitNodesDrag(others)
      useProjectStore.getState().commitHistory()
    },
    [personById, moveNode, commitNodeDrag, commitNodesDrag],
  )

  const handleNodeClick = useCallback(
    (event: ReactMouseEvent, node: Node) => {
      if (!personById.has(node.id)) return
      if (event.ctrlKey || event.metaKey) togglePersonSelection(node.id)
      else selectPerson(node.id)
    },
    [personById, selectPerson, togglePersonSelection],
  )

  const handleConnect = (connection: Connection) => {
    if (!connection.source || !connection.target) return
    if (connection.source === connection.target) {
      toast.error('不能与同一个人建立关系')
      return
    }
    openRelationCreate(connection.source, connection.target)
  }

  const pinnedCount = useMemo(() => layouts.filter((layout) => layout.pinned).length, [layouts])

  return (
    <main className="relative flex min-w-0 flex-1" aria-label="关系画布">
      <div ref={containerRef} className="relative min-h-0 flex-1 bg-canvas">
        {persons.length === 0 ? (
          <div className="flex h-full items-center justify-center p-8">
            <div className="nm-material-strong max-w-sm rounded-2xl border border-border/70 px-8 py-8 text-center shadow-float">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                <Network className="size-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.01em]">还没有人物</h3>
              <p className="mt-1.5 text-[13px] leading-5 text-muted-foreground">
                先在左栏新建人物，再回到这里建立关系。
              </p>
            </div>
          </div>
        ) : !layoutReady ? (
          <div className="nm-canvas-chip absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full px-3 py-1.5 text-[11px] text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            正在布局…
          </div>
        ) : (
          <>
            <ReactFlow
              nodes={canvasNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onInit={applyInitialViewport}
              onNodesChange={handleNodesChange}
              onNodeDragStart={handleNodeDragStart}
              onNodeDrag={handleNodeDrag}
              onNodeDragStop={handleNodeDragStop}
              onNodeClick={handleNodeClick}
              onEdgeClick={(_, edge) => selectRelation(edge.id)}
              onPaneClick={() => clearSelection()}
              onMoveEnd={(_, viewport) => setViewportState(viewport)}
              onConnect={handleConnect}
              nodesConnectable
              elementsSelectable={false}
              nodesFocusable={false}
              edgesFocusable={false}
              deleteKeyCode={null}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              connectionLineStyle={{ stroke: 'var(--primary)', strokeWidth: 1.6 }}
            >
              <Background variant={BackgroundVariant.Dots} gap={26} size={1.2} color="var(--dot)" />
            </ReactFlow>

            <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-wrap items-center gap-2">
              <div className="nm-canvas-chip flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] text-muted-foreground">
                <Network className="size-3.5 text-primary" aria-hidden="true" />
                <span>
                  <b className="font-semibold text-foreground">{persons.length}</b> 人物
                </span>
                <span className="text-muted-foreground/40">·</span>
                <span>
                  <b className="font-semibold text-foreground">{relations.length}</b> 关系
                </span>
                <span className="text-muted-foreground/40">·</span>
                <span>
                  <b className="font-semibold text-foreground">{groups.length}</b> 群体
                </span>
                {pinnedCount > 0 && (
                  <>
                    <span className="text-muted-foreground/40">·</span>
                    <span>固定 {pinnedCount}</span>
                  </>
                )}
                {selectedItems.length > 1 && (
                  <>
                    <span className="text-muted-foreground/40">·</span>
                    <span className="font-medium text-primary">已选 {selectedItems.length}</span>
                  </>
                )}
              </div>
              {projectId === SAMPLE_PROJECT_ID && (
                <div
                  className="nm-canvas-chip rounded-full px-3 py-1.5 text-[11px] text-muted-foreground"
                  title="这是内置示例项目：人物与关系均为演示数据，可自由修改或删除。"
                >
                  <span className="font-medium text-foreground">示例数据</span>
                  <span className="text-muted-foreground/40"> · </span>
                  关系已预填，可直接编辑
                </div>
              )}
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center pr-[344px] pl-4">
              <div
                className="nm-material pointer-events-auto flex items-center gap-0.5 rounded-full border border-border/70 p-1 shadow-float"
                role="group"
                aria-label="画布工具栏"
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full"
                  title="缩小"
                  aria-label="缩小"
                  onClick={() => void zoomOut({ duration: 150 })}
                >
                  <Minus aria-hidden="true" />
                </Button>
                <button
                  type="button"
                  onClick={() => void zoomTo(1, { duration: 200 })}
                  title="重置为 100%"
                  aria-label={`当前缩放 ${Math.round(zoom * 100)}%，点击重置为 100%`}
                  className="h-8 min-w-11 rounded-full px-1.5 text-[11px] font-medium tabular-nums text-muted-foreground transition-colors duration-150 hover:bg-fill hover:text-foreground"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full"
                  title="放大"
                  aria-label="放大"
                  onClick={() => void zoomIn({ duration: 150 })}
                >
                  <Plus aria-hidden="true" />
                </Button>
                <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full"
                  title="适应视图"
                  aria-label="适应视图"
                  onClick={() => fitToRects(canvasRects, 200)}
                >
                  <Maximize2 aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full"
                  title="重新自动布局（保留手动位置）"
                  aria-label="重新自动布局"
                  disabled={layouting || persons.length === 0}
                  onClick={() => void handleRelayout()}
                >
                  {layouting ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <RotateCcw aria-hidden="true" />
                  )}
                </Button>
                <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
                <GraphExportActions disabled={!layoutReady || layouting} />
                <CanvasHelp />
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  )
}

function CanvasHelp() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="rounded-full"
          title="画布操作说明"
          aria-label="画布操作说明"
        >
          <CircleHelp aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-72">
        <p className="px-1 text-[12px] font-semibold">画布操作</p>
        <ul className="mt-1.5 space-y-1.5 px-1 text-[11px] leading-4 text-muted-foreground">
          <li>· 拖动人物卡片调整位置，松手后位置会被记住。</li>
          <li>· 拖动群体标题条可移动整组成员；ctrl+点击可多选后一起拖动。</li>
          <li>
            · 悬停人物卡片，从左右两侧的圆点拖到另一人物即可建立关系；连线自动接在最近的边上。
          </li>
          <li>· 滚轮缩放，拖动画布空白处平移；底部工具栏可适应视图或重新布局。</li>
          <li>· 选中人物、群体或关系线后按 Delete 删除；删除群体或多个人物会先确认。</li>
          <li>· Ctrl+Z 撤回上一步修改（创建、编辑、拖动、删除等）。</li>
        </ul>
      </PopoverContent>
    </Popover>
  )
}
