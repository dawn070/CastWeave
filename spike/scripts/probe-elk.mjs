// 一次性诊断脚本：对比 ELK 不同算法在测试数据上的排布质量。
// 用法：node scripts/probe-elk.mjs
import ELK from 'elkjs/lib/elk.bundled.js'

const elk = new ELK()

const groups = ['g_sakuraki', 'g_kurihara', 'g_yamanouchi']
const persons = [
  ['p_chizuru', 'g_sakuraki'], ['p_yoichi', 'g_sakuraki'], ['p_rie', 'g_sakuraki'], ['p_shizue', 'g_sakuraki'],
  ['p_yumiko', 'g_kurihara'], ['p_masanao', 'g_kurihara'], ['p_tomoka', 'g_kurihara'], ['p_masaya', 'g_kurihara'],
  ['p_katsurako', 'g_yamanouchi'], ['p_shunsaku', 'g_yamanouchi'], ['p_nanami', 'g_yamanouchi'], ['p_kaito', 'g_yamanouchi'],
  ['p_tokiko', null], ['p_kaga', null],
]
const edges = [
  ['p_chizuru', 'p_yoichi'], ['p_chizuru', 'p_rie'], ['p_yoichi', 'p_rie'], ['p_shizue', 'p_rie'], ['p_shizue', 'p_chizuru'],
  ['p_yumiko', 'p_masanao'], ['p_yumiko', 'p_tomoka'], ['p_masanao', 'p_tomoka'], ['p_tomoka', 'p_masaya'], ['p_yumiko', 'p_masaya'],
  ['p_katsurako', 'p_shunsaku'], ['p_shunsaku', 'p_kaito'], ['p_katsurako', 'p_nanami'], ['p_kaito', 'p_nanami'],
  ['p_rie', 'p_masanao'], ['p_yoichi', 'p_masanao'], ['p_yoichi', 'p_masanao'], ['p_shunsaku', 'p_kaga'],
  ['p_chizuru', 'p_tokiko'], ['p_tokiko', 'p_kaga'], ['p_kaga', 'p_masanao'],
]

const W = 150
const H = 58

const candidates = {
  layeredRight: { 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT' },
  layeredDown: { 'elk.algorithm': 'layered', 'elk.direction': 'DOWN' },
  layeredRightTight: {
    'elk.algorithm': 'layered',
    'elk.direction': 'RIGHT',
    'elk.layered.spacing.nodeNodeBetweenLayers': '70',
    'elk.spacing.nodeNode': '30',
    'elk.spacing.componentComponent': '50',
  },
  stress240: { 'elk.algorithm': 'stress', 'elk.stress.desiredEdgeLength': '240', 'elk.spacing.nodeNode': '40' },
  stress220_a16: { 'elk.algorithm': 'stress', 'elk.stress.desiredEdgeLength': '220', 'elk.spacing.nodeNode': '40', 'elk.aspectRatio': '1.6' },
  stress180_a16: { 'elk.algorithm': 'stress', 'elk.stress.desiredEdgeLength': '180', 'elk.spacing.nodeNode': '50', 'elk.aspectRatio': '1.6' },
  stressApp: { 'elk.algorithm': 'stress', 'elk.stress.desiredEdgeLength': '220', 'elk.spacing.nodeNode': '40', 'elk.aspectRatio': '1.5' },
  stressNoAspect: { 'elk.algorithm': 'stress', 'elk.stress.desiredEdgeLength': '220', 'elk.spacing.nodeNode': '40' },
  force: { 'elk.algorithm': 'force', 'elk.force.iterations': '400', 'elk.spacing.nodeNode': '90', 'elk.aspectRatio': '1.6' },
  mrtree: { 'elk.algorithm': 'mrtree', 'elk.direction': 'DOWN', 'elk.spacing.nodeNode': '50' },
}

function overlapCount(nodes, boxes) {
  let overlaps = 0
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i]
      const b = nodes[j]
      if (a.parent === b.parent) continue
      if (boxes.some((box) => box === a.parent || box === b.parent)) continue
      const overlapX = a.x < b.x + W && b.x < a.x + W
      const overlapY = a.y < b.y + H && b.y < a.y + H
      if (overlapX && overlapY) overlaps++
    }
  }
  return overlaps
}

for (const [name, options] of Object.entries(candidates)) {
  const children = groups.map((id) => ({
    id,
    layoutOptions: {
      'elk.padding': '[top=40,left=24,bottom=24,right=24]',
      ...(options['elk.algorithm'] === 'layered'
        ? { 'elk.direction': options['elk.direction'] === 'DOWN' ? 'RIGHT' : 'DOWN' }
        : {}),
    },
    children: persons.filter(([, g]) => g === id).map(([pid]) => ({ id: pid, width: W, height: H })),
  }))
  for (const [pid, g] of persons) if (!g) children.push({ id: pid, width: W, height: H })

  const graph = {
    id: 'root',
    layoutOptions: {
      ...options,
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': options['elk.algorithm'] === 'layered' ? 'SPLINES' : 'POLYLINE',
      'elk.padding': '[top=24,left=24,bottom=24,right=24]',
    },
    children,
    edges: edges.map(([s, t], i) => ({ id: `e${i}`, sources: [s], targets: [t] })),
  }

  const started = performance.now()
  const result = await elk.layout(graph)
  const ms = performance.now() - started
  const boxes = (result.children ?? []).filter((c) => groups.includes(c.id))
  const plain = (result.children ?? []).filter((c) => !groups.includes(c.id))

  // ELK 的子节点坐标是绝对值（已实测），这里统一换算成父节点相对坐标
  const leaves = []
  for (const box of boxes) {
    for (const member of box.children ?? []) {
      leaves.push({ id: member.id, parent: box.id, x: (member.x ?? 0) - (box.x ?? 0), y: (member.y ?? 0) - (box.y ?? 0) })
    }
  }
  for (const node of plain) leaves.push({ id: node.id, parent: null, x: node.x ?? 0, y: node.y ?? 0 })

  const right = Math.max(...boxes.map((b) => (b.x ?? 0) + (b.width ?? 0)), ...plain.map((n) => (n.x ?? 0) + W))
  const bottom = Math.max(...boxes.map((b) => (b.y ?? 0) + (b.height ?? 0)), ...plain.map((n) => (n.y ?? 0) + H))
  const groupSizes = boxes.map((b) => `${b.id.replace('g_', '')}:${Math.round(b.width ?? 0)}x${Math.round(b.height ?? 0)}`)

  console.log(
    `${name.padEnd(16)} ${ms.toFixed(0).padStart(4)}ms canvas=${Math.round(right)}x${Math.round(bottom)} overlaps=${overlapCount(leaves, groups)} groups=[${groupSizes.join(' ')}]`,
  )
}
