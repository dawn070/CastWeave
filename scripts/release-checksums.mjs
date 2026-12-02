/**
 * 生成 GitHub Release 用的 SHA256 校验文件。
 *
 * 默认扫描 NSIS 安装包目录，输出 SHA256SUMS.txt：
 *   node scripts/release-checksums.mjs [目录]
 *
 * 每次重新构建或签名后都要重新生成：签名会改变文件字节。
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const target = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : path.join(repoRoot, 'src-tauri', 'target', 'release', 'bundle', 'nsis')

if (!fs.existsSync(target)) {
  console.error(`找不到目录：${target}\n请先运行 npm run desktop:build`)
  process.exit(1)
}

const files = fs
  .readdirSync(target)
  .filter((name) => name.toLowerCase().endsWith('.exe') && !/uninstall/i.test(name))
  .sort()

if (files.length === 0) {
  console.error(`目录中没有安装包：${target}`)
  process.exit(1)
}

function sha256(filePath) {
  const hash = createHash('sha256')
  hash.update(fs.readFileSync(filePath))
  return hash.digest('hex')
}

const lines = files.map((name) => `${sha256(path.join(target, name))}  ${name}`)
const output = path.join(target, 'SHA256SUMS.txt')
fs.writeFileSync(output, `${lines.join('\n')}\n`, 'utf8')

console.log(lines.join('\n'))
console.log(`\n已写入 ${output}`)
