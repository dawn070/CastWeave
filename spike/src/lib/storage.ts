export interface Point {
  x: number
  y: number
}

const PREFIX = 'novelmap-spike:'

export function loadPositions(key: string): Record<string, Point> {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const result: Record<string, Point> = {}
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value && typeof value === 'object') {
        const p = value as Partial<Point>
        if (typeof p.x === 'number' && typeof p.y === 'number') result[id] = { x: p.x, y: p.y }
      }
    }
    return result
  } catch {
    return {}
  }
}

export function savePositions(key: string, positions: Record<string, Point>): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(positions))
  } catch {
    // 原型阶段不处理配额失败
  }
}

export function clearPositions(key: string): void {
  localStorage.removeItem(PREFIX + key)
}

export interface Displacement {
  compared: number
  moved: number
  max: number
  avg: number
}

/** 统计新增节点后，原有节点的位移，用来验证「不无故全图重排」。 */
export function measureDisplacement(
  before: Record<string, Point>,
  after: Record<string, Point>,
): Displacement {
  let compared = 0
  let moved = 0
  let max = 0
  let sum = 0
  for (const [id, previous] of Object.entries(before)) {
    const next = after[id]
    if (!next) continue
    compared += 1
    const distance = Math.hypot(next.x - previous.x, next.y - previous.y)
    if (distance > 0.5) moved += 1
    max = Math.max(max, distance)
    sum += distance
  }
  return { compared, moved, max, avg: compared === 0 ? 0 : sum / compared }
}

export function round(value: number): number {
  return Math.round(value * 10) / 10
}
