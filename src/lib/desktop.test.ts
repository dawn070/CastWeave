import { describe, expect, it } from 'vitest'

import { bytesToBase64, fileNameFromPath, isDesktop } from '@/lib/desktop'

describe('桌面端桥接的纯函数', () => {
  it('从 Windows 与 POSIX 路径取文件名', () => {
    expect(fileNameFromPath('C:\\Users\\writer\\小说\\CastWeave 项目.castweave')).toBe(
      'CastWeave 项目.castweave',
    )
    expect(fileNameFromPath('/home/writer/castweave.json')).toBe('castweave.json')
    expect(fileNameFromPath('castweave.json')).toBe('castweave.json')
  })

  it('base64 分块编码与标准实现一致', () => {
    const bytes = new Uint8Array(0x8000 * 2 + 17)
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = index % 251

    const encoded = bytesToBase64(bytes)
    const decoded = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))
    expect(decoded).toEqual(bytes)
  })

  it('浏览器环境不识别为桌面端', () => {
    expect(isDesktop()).toBe(false)
  })
})
