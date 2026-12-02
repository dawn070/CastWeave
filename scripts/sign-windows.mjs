/**
 * Windows Authenticode 本地签名包装器。
 *
 * 由 `src-tauri/tauri.signing.conf.json` 的 signCommand 调用，
 * Tauri 会把 `%1` 替换成待签名文件的绝对路径。
 *
 * 环境变量：
 *   CASTWEAVE_SIGN_CERT_SHA1     证书 SHA1 指纹（证书已装进“当前用户/个人”）
 *   CASTWEAVE_SIGN_PFX           .pfx 文件路径（没有指纹时使用）
 *   CASTWEAVE_SIGN_PFX_PASSWORD  .pfx 密码
 *   CASTWEAVE_SIGN_TIMESTAMP     RFC3161 时间戳地址，默认 http://timestamp.digicert.com
 *   CASTWEAVE_SIGN_SIGTOOL       signtool.exe 路径（可选，默认自动查找）
 *
 * 只用于本机/自持证书的签名；SignPath / Azure Trusted Signing 属于云端签名，
 * 见 docs/signing.md。
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const file = process.argv[2]
if (!file || !fs.existsSync(file)) {
  console.error('[sign] 缺少待签名文件，或文件不存在：', file ?? '(未传入)')
  process.exit(1)
}

if (process.platform !== 'win32') {
  console.error('[sign] 该脚本只支持 Windows Authenticode 签名')
  process.exit(1)
}

const thumbprint = process.env.CASTWEAVE_SIGN_CERT_SHA1?.replace(/\s+/g, '')
const pfx = process.env.CASTWEAVE_SIGN_PFX
const pfxPassword = process.env.CASTWEAVE_SIGN_PFX_PASSWORD ?? ''
const timestamp = process.env.CASTWEAVE_SIGN_TIMESTAMP ?? 'http://timestamp.digicert.com'

if (!thumbprint && !pfx) {
  console.error(
    [
      '[sign] 未配置签名证书。',
      '  设置 CASTWEAVE_SIGN_CERT_SHA1（证书指纹）或 CASTWEAVE_SIGN_PFX（.pfx 路径）后重试。',
      '  如果暂时不签名，请使用 `npm run desktop:build`，不要使用 `desktop:build:signed`。',
    ].join('\n'),
  )
  process.exit(1)
}

/** 在 Windows Kits 下找最新的 signtool，找不到再退回 PATH */
function findSignTool() {
  if (process.env.CASTWEAVE_SIGN_SIGTOOL) {
    if (!fs.existsSync(process.env.CASTWEAVE_SIGN_SIGTOOL)) {
      throw new Error(`CASTWEAVE_SIGN_SIGTOOL 不存在：${process.env.CASTWEAVE_SIGN_SIGTOOL}`)
    }
    return process.env.CASTWEAVE_SIGN_SIGTOOL
  }

  const kitsBin = 'C:\\Program Files (x86)\\Windows Kits\\10\\bin'
  if (fs.existsSync(kitsBin)) {
    const versions = fs
      .readdirSync(kitsBin)
      .filter((name) => /^\d+(\.\d+)+$/.test(name))
      .sort((a, b) => {
        const left = a.split('.').map(Number)
        const right = b.split('.').map(Number)
        for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
          const delta = (right[index] ?? 0) - (left[index] ?? 0)
          if (delta !== 0) return delta
        }
        return 0
      })
    for (const version of versions) {
      const candidate = path.join(kitsBin, version, 'x64', 'signtool.exe')
      if (fs.existsSync(candidate)) return candidate
    }
  }

  try {
    const found = execFileSync('where', ['signtool.exe'], { encoding: 'utf8' })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean)
    if (found) return found
  } catch {
    // 继续走报错
  }
  throw new Error('找不到 signtool.exe，请安装 Windows SDK 或设置 CASTWEAVE_SIGN_SIGTOOL')
}

const signtool = findSignTool()
const args = ['sign', '/fd', 'sha256', '/tr', timestamp, '/td', 'sha256']
if (thumbprint) {
  args.push('/sha1', thumbprint)
} else {
  args.push('/f', pfx)
  if (pfxPassword) args.push('/p', pfxPassword)
}
args.push(file)

console.log(`[sign] ${path.basename(file)}`)
execFileSync(signtool, args, { stdio: 'inherit' })

// 证书链不可信时 verify 会失败：这种情况下签名对 SmartScreen 也没有意义，直接让构建失败
execFileSync(signtool, ['verify', '/pa', '/q', file], { stdio: 'inherit' })
console.log(`[sign] 完成：${path.basename(file)}`)
