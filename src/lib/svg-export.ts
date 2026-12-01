import {
  boundsOfRects,
  GRAPH_NODE_HEIGHT,
  GRAPH_NODE_WIDTH,
  groupBoxFor,
  isCrossGroupRelation,
  layoutPositions,
  personRect,
  primaryGroupOf,
  relationEndpoints,
  relationLabelBoxes,
  type Point,
  type Rect,
} from '@/lib/graph-layout'
import { resolveGroupColor, UNGROUPED_COLOR, withAlpha } from '@/lib/group-palette'
import { edgeOffsets } from '@/lib/relations'
import type { Group, NodeLayout, Person, Project, Relation } from '@/types/models'

/**
 * 从数据模型生成 SVG（技术选型 §7.1，阶段 6 视觉同步）。
 *
 * 不截取画布：React Flow 用 HTML 渲染，截屏既拿不到矢量图，也会带上工具栏与选中态。
 * 这里按与画布相同的几何规则重绘：
 * - 群体区域 = 成员包围盒外扩（graph-layout.groupBoxFor）；
 * - 关系 = 二次贝塞尔曲线，平行边按 edgeOffsets 错开；
 * - 标签 = 与画布共用的 relationLabelBoxes，保证导出与看到的一致。
 *
 * 支持浅色 / 深色两套配色；字体优先使用内嵌的 Inter（仅拉丁字母与数字），
 * 中文回落到系统字体。导出始终画完整图谱：折叠不影响导出内容。
 */

export type ExportTheme = 'light' | 'dark'

export interface GraphExportOptions {
  theme?: ExportTheme
  /** Inter 拉丁子集的 data URL（由 Vite `?inline` 提供），用于让导出文件字形与界面一致 */
  fontDataUrl?: string
}

interface ExportPalette {
  background: string
  nodeFill: string
  nodeStroke: string
  nodeText: string
  mutedText: string
  labelFill: string
  labelStroke: string
  labelText: string
  edge: string
  edgeStrong: string
  genderMale: string
  genderFemale: string
  groupFillAlpha: number
  shadowColor: string
  shadowOpacity: number
}

const PALETTES: Record<ExportTheme, ExportPalette> = {
  light: {
    background: '#f7f7fa',
    nodeFill: '#ffffff',
    nodeStroke: 'rgba(60, 60, 67, 0.10)',
    nodeText: '#1c1c1e',
    mutedText: '#5e5e64',
    labelFill: '#ffffff',
    labelStroke: '#dcdce2',
    labelText: '#3a3a3c',
    edge: '#a2a7b2',
    edgeStrong: '#6f7582',
    genderMale: '#0a84ff',
    genderFemale: '#ff2d55',
    groupFillAlpha: 0.04,
    shadowColor: '#101828',
    shadowOpacity: 0.1,
  },
  dark: {
    background: '#08080a',
    nodeFill: '#1c1c1e',
    nodeStroke: 'rgba(255, 255, 255, 0.09)',
    nodeText: '#f2f2f7',
    mutedText: '#a1a1a8',
    labelFill: '#1c1c1e',
    labelStroke: 'rgba(255, 255, 255, 0.14)',
    labelText: '#d1d1d6',
    edge: '#5c5c64',
    edgeStrong: '#93939b',
    genderMale: '#64b5ff',
    genderFemale: '#ff6482',
    groupFillAlpha: 0.08,
    shadowColor: '#000000',
    shadowOpacity: 0.45,
  },
}

const EXPORT_MARGIN = 24
const LABEL_FONT_SIZE = 10
/** 关系箭头尺寸（SVG 用户单位）；与画布 11px 的观感对齐 */
const ARROW_MARKER_SIZE = 9
const FONT_FAMILY =
  "'CastWeave Inter', 'Inter Variable', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"

export interface GraphExportInput {
  project: Project
  groups: Group[]
  persons: Person[]
  relations: Relation[]
  layouts: NodeLayout[]
}

export interface GraphSvg {
  svg: string
  width: number
  height: number
}

export function buildGraphSvg(input: GraphExportInput, options: GraphExportOptions = {}): GraphSvg {
  const { project, groups, persons, relations, layouts } = input
  const theme = options.theme ?? 'light'
  const palette = PALETTES[theme]
  const positions = layoutPositions(layouts)
  const missing = persons.filter((person) => !positions.has(person.id))
  if (missing.length > 0) {
    throw new Error(`还有 ${missing.length} 个人物没有坐标，请先完成自动布局再导出`)
  }

  const personById = new Map(persons.map((person) => [person.id, person]))
  const groupById = new Map(groups.map((group) => [group.id, group]))

  const personRects = persons.map((person) => personRect(positions.get(person.id)!))
  const groupBoxes = groups.flatMap((group) => {
    const points = persons
      .filter((person) => primaryGroupOf(person) === group.id)
      .map((person) => positions.get(person.id)!)
    const box = groupBoxFor(points)
    return box ? [{ group, box }] : []
  })

  const offsets = edgeOffsets(relations)
  // 跨群体边后绘制，叠在群体内边之上（与画布一致）
  const ordered = [...relations].sort(
    (first, second) =>
      Number(isCrossGroupRelation(first, personById)) -
      Number(isCrossGroupRelation(second, personById)),
  )
  const labels = relationLabelBoxes(ordered, positions, offsets, personRects)

  const bounds = boundsOfRects([
    ...personRects,
    ...groupBoxes.map((item) => item.box),
    ...labels.values(),
  ])
  if (!bounds) throw new Error('项目里还没有可导出的内容')

  const width = Math.ceil(bounds.width + EXPORT_MARGIN * 2)
  const height = Math.ceil(bounds.height + EXPORT_MARGIN * 2)

  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  )
  parts.push(`<title>${escapeXml(project.name)}</title>`)
  if (options.fontDataUrl) parts.push(renderFontFace(options.fontDataUrl))
  parts.push(renderDefs(palette))
  parts.push(`<rect width="${width}" height="${height}" fill="${palette.background}"/>`)
  parts.push(
    `<g transform="translate(${num(EXPORT_MARGIN - bounds.x)}, ${num(EXPORT_MARGIN - bounds.y)})">`,
  )

  for (const { group, box } of groupBoxes) {
    const members = persons.filter((person) => primaryGroupOf(person) === group.id)
    parts.push(renderGroupRegion(group, box, members.length, theme, palette))
  }

  for (const relation of ordered) {
    const source = positions.get(relation.sourceId)
    const target = positions.get(relation.targetId)
    if (!source || !target) continue
    parts.push(
      renderRelation(
        relation,
        source,
        target,
        offsets.get(relation.id) ?? 0,
        isCrossGroupRelation(relation, personById),
        palette,
      ),
    )
  }

  for (const person of persons) {
    const primaryGroup = personByPrimaryGroup(person, groupById)
    parts.push(renderPerson(person, positions.get(person.id)!, primaryGroup, theme, palette))
  }

  for (const relation of ordered) {
    const box = labels.get(relation.id)
    if (box) parts.push(renderLabel(relation.type, box, palette))
  }

  parts.push('</g>', '</svg>')
  return { svg: parts.join('\n'), width, height }
}

function renderFontFace(fontDataUrl: string): string {
  return `<style>@font-face{font-family:'CastWeave Inter';src:url(${fontDataUrl}) format('woff2');font-weight:100 900;font-style:normal;font-display:block;}</style>`
}

function renderDefs(palette: ExportPalette): string {
  const marker = (id: string, color: string) =>
    `<marker id="${id}" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="${ARROW_MARKER_SIZE}" markerHeight="${ARROW_MARKER_SIZE}" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="${color}"/></marker>`

  return [
    '<defs>',
    marker('nm-arrow', palette.edge),
    marker('nm-arrow-cross', palette.edgeStrong),
    `<filter id="nm-card-shadow" x="-25%" y="-40%" width="150%" height="180%">`,
    `<feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="${palette.shadowColor}" flood-opacity="${palette.shadowOpacity}"/>`,
    '</filter>',
    '</defs>',
  ].join('')
}

function renderGroupRegion(
  group: Group,
  box: Rect,
  memberCount: number,
  theme: ExportTheme,
  palette: ExportPalette,
): string {
  const color = resolveGroupColor(group.color, theme)
  const title = fitText(group.name, box.width - 72, 11.5)
  return [
    '<g>',
    `<rect x="${num(box.x)}" y="${num(box.y)}" width="${num(box.width)}" height="${num(box.height)}" rx="18" fill="${withAlpha(color, palette.groupFillAlpha)}" stroke="${withAlpha(color, 0.4)}" stroke-width="1" stroke-dasharray="5 4"/>`,
    `<circle cx="${num(box.x + 16)}" cy="${num(box.y + 21)}" r="3" fill="${color}"/>`,
    `<text x="${num(box.x + 24)}" y="${num(box.y + 25)}" font-family="${FONT_FAMILY}" font-size="11.5" font-weight="600" fill="${palette.nodeText}">${escapeXml(title)}</text>`,
    `<text x="${num(box.x + box.width - 12)}" y="${num(box.y + 25)}" font-family="${FONT_FAMILY}" font-size="10.5" fill="${palette.mutedText}" text-anchor="end">${memberCount} 人</text>`,
    '</g>',
  ].join('')
}

function renderPerson(
  person: Person,
  point: Point,
  primaryGroup: Group | undefined,
  theme: ExportTheme,
  palette: ExportPalette,
): string {
  const color = primaryGroup ? resolveGroupColor(primaryGroup.color, theme) : UNGROUPED_COLOR
  const genderMark = person.gender === 'male' ? '♂' : person.gender === 'female' ? '♀' : ''
  const name = fitText(person.name, GRAPH_NODE_WIDTH - 38 - (genderMark ? 15 : 0), 13)
  const groupName = fitText(primaryGroup?.name ?? '未分组', GRAPH_NODE_WIDTH - 38, 10.5)
  // 性别符号用系统符号字体，避免内嵌 Inter 拉丁子集缺少 ♂ / ♀ 字形
  const nameText = genderMark
    ? `${escapeXml(name)}<tspan font-family="'Segoe UI Symbol', 'Apple Symbols', sans-serif" font-size="12" fill="${person.gender === 'male' ? palette.genderMale : palette.genderFemale}"> ${genderMark}</tspan>`
    : escapeXml(name)
  return [
    '<g>',
    `<rect x="${num(point.x)}" y="${num(point.y)}" width="${GRAPH_NODE_WIDTH}" height="${GRAPH_NODE_HEIGHT}" rx="14" fill="${palette.nodeFill}" stroke="${palette.nodeStroke}" filter="url(#nm-card-shadow)"/>`,
    `<circle cx="${num(point.x + 16)}" cy="${num(point.y + 21)}" r="3.5" fill="${color}"/>`,
    `<text x="${num(point.x + 27)}" y="${num(point.y + 25)}" font-family="${FONT_FAMILY}" font-size="13" font-weight="600" fill="${palette.nodeText}">${nameText}</text>`,
    `<text x="${num(point.x + 27)}" y="${num(point.y + 42)}" font-family="${FONT_FAMILY}" font-size="10.5" fill="${palette.mutedText}">${escapeXml(groupName)}</text>`,
    '</g>',
  ].join('')
}

function renderRelation(
  relation: Relation,
  source: Point,
  target: Point,
  offset: number,
  crossGroup: boolean,
  palette: ExportPalette,
): string {
  // 端点落在两张卡片最近边的边框上；与画布共用同一套几何
  const endpoints = relationEndpoints(source, target, offset)
  const color = crossGroup ? palette.edgeStrong : palette.edge
  const strokeWidth = crossGroup ? 1.7 : 1.3
  const marker = relation.directed
    ? ` marker-end="url(#${crossGroup ? 'nm-arrow-cross' : 'nm-arrow'})"`
    : ''

  return `<path d="M ${num(endpoints.source.x)} ${num(endpoints.source.y)} Q ${num(endpoints.control.x)} ${num(endpoints.control.y)} ${num(endpoints.target.x)} ${num(endpoints.target.y)}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round"${marker}/>`
}

function renderLabel(label: string, box: Rect, palette: ExportPalette): string {
  const width = estimateTextWidth(label, LABEL_FONT_SIZE) + 12
  const height = 16
  const centerX = box.x + box.width / 2
  const centerY = box.y + box.height / 2
  const x = centerX - width / 2
  const y = centerY - height / 2
  const text = fitText(label, width - 8, LABEL_FONT_SIZE)
  return [
    '<g>',
    `<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${height}" rx="5" fill="${palette.labelFill}" stroke="${palette.labelStroke}" stroke-width="0.8"/>`,
    `<text x="${num(centerX)}" y="${num(centerY + 3.4)}" font-family="${FONT_FAMILY}" font-size="${LABEL_FONT_SIZE}" fill="${palette.labelText}" text-anchor="middle">${escapeXml(text)}</text>`,
    '</g>',
  ].join('')
}

function personByPrimaryGroup(person: Person, groupById: Map<string, Group>): Group | undefined {
  const primary = primaryGroupOf(person)
  return primary ? groupById.get(primary) : undefined
}

const CJK_PATTERN = /[\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]/

function charWidth(char: string, fontSize: number): number {
  return CJK_PATTERN.test(char) ? fontSize : fontSize * 0.56
}

function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0
  for (const char of text) width += charWidth(char, fontSize)
  return width
}

/** 超出宽度时截断并加省略号，避免长姓名/长关系标签溢出卡片 */
export function fitText(text: string, maxWidth: number, fontSize: number): string {
  if (estimateTextWidth(text, fontSize) <= maxWidth) return text
  const ellipsisWidth = estimateTextWidth('…', fontSize)
  let result = ''
  let width = 0
  for (const char of text) {
    const next = charWidth(char, fontSize)
    if (width + next + ellipsisWidth > maxWidth) break
    result += char
    width += next
  }
  return `${result}…`
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function num(value: number): number {
  return Math.round(value * 100) / 100
}
