/**
 * 稳定 ID 生成：实体 ID 一旦生成就不随姓名或群体变化。
 * 使用 crypto.randomUUID，非安全上下文（如 jsdom）下退化为时间戳 + 随机串。
 */
export function createId(prefix: 'project' | 'person' | 'group' | 'relation'): string {
  const random =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}_${random}`
}
