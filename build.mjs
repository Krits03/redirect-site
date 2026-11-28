#!/usr/bin/env node
/* 构建：把 src/ 里的模板用环境变量渲染到 dist/
 *
 *   REDIRECT_TARGET  新站地址，默认 https://site.kr-zhan.top
 *   REDIRECT_DELAY   等待毫秒数，默认 3000
 *
 * 用法:
 *   node build.mjs
 *   REDIRECT_TARGET=https://example.com REDIRECT_DELAY=5000 node build.mjs
 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const SRC = join(ROOT, 'src')
const DIST = join(ROOT, 'dist')

const rawTarget = process.env.REDIRECT_TARGET || 'https://site.kr-zhan.top'
const rawDelay = process.env.REDIRECT_DELAY || '3000'

let target
try {
  target = new URL(rawTarget)
} catch {
  console.error(`✗ REDIRECT_TARGET 不是合法 URL: ${rawTarget}`)
  process.exit(1)
}
if (target.protocol !== 'http:' && target.protocol !== 'https:') {
  console.error(`✗ REDIRECT_TARGET 必须是 http(s): ${rawTarget}`)
  process.exit(1)
}

const delay = Number(rawDelay)
if (!Number.isFinite(delay) || delay < 0) {
  console.error(`✗ REDIRECT_DELAY 必须是非负数字（毫秒）: ${rawDelay}`)
  process.exit(1)
}

const vars = {
  '{{TARGET}}': target.href,
  '{{TARGET_HOST}}': `${target.host}${target.pathname === '/' ? '' : target.pathname.replace(/\/$/, '')}`,
  '{{DELAY_MS}}': String(delay),
  '{{DELAY_SEC}}': String(Math.ceil(delay / 1000)),
}

function render(text) {
  return Object.entries(vars).reduce((out, [key, value]) => out.split(key).join(value), text)
}

await rm(DIST, { recursive: true, force: true })
await mkdir(DIST, { recursive: true })
await cp(SRC, DIST, { recursive: true })

const html = render(await readFile(join(SRC, 'index.html'), 'utf8'))
await writeFile(join(DIST, 'index.html'), html)
await writeFile(join(DIST, '404.html'), html) // Pages 对未匹配路径回退到它，保证任意路径都能跳

await writeFile(
  join(DIST, 'config.js'),
  `window.REDIRECT_CONFIG = ${JSON.stringify({ target: target.href, delay }, null, 2)}\n`,
)

const left = html.match(/\{\{[A-Z_]+\}\}/g)
if (left) {
  console.error(`✗ 还有未替换的占位符: ${[...new Set(left)].join(', ')}`)
  process.exit(1)
}

console.log(`✓ dist/ 已生成`)
console.log(`  目标: ${target.href}`)
console.log(`  等待: ${delay}ms (${vars['{{DELAY_SEC}}']}s)`)
