#!/usr/bin/env node
/**
 * 技能包自检 v0
 *
 * 契约（P3 会把六份统一到这 7 项，判据一致、实现各自独立）：
 *   1 frontmatter 合法      2 必需文件齐全      3 相对引用可解析
 *   4 分册无孤儿            5 tokens 预算       6 无信息泄漏      7 阴性对照
 *
 * 用法：node verify.mjs [--strict]
 *   --strict 把 warn 也算失败（P2 瘦身完成后用它当门禁）
 * 退出码：失败项数量
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const STRICT = process.argv.includes('--strict')

// ── 每个包只改这一块 ────────────────────────────────────────────────
const CONFIG = {
  skillName: 'java-backend-architecture',
  requireDirNameMatch: false,
  tokenBudget: 4500,
  requiredFiles: ['SKILL.md','CHECKLIST.md','CONDENSED.md','DEPENDENCIES.md','PROMPT.md','RUNBOOK.md','VERSION'],
  refPrefixes: ['references/', 'scripts/', 'templates/', 'evals/', 'assets/'],
  refFiles: ['RUNBOOK.md', 'CHECKLIST.md', 'CONDENSED.md', 'PROMPT.md', 'DEPENDENCIES.md',
             'MIGRATION-NOTES.md', 'SKILL.en.md', 'VERSION', 'CHANGELOG.md', 'README.md',
             'LICENSE', 'verify.mjs'],
  // 有些引用是「生成物里的路径」而不是包内路径（如 scripts/gates/x.mjs），
  // 它们实际由 templates/ 提供；允许回退到 templates/ 下解析。
  templateFallback: true,
}
// ────────────────────────────────────────────────────────────────

const fails = []
const warns = []
const fail = m => fails.push(m)
const warn = m => warns.push(m)
const read = p => readFileSync(join(ROOT, p), 'utf8')
const exists = p => existsSync(join(ROOT, p))

// 1. frontmatter ────────────────────────────────────────────────
let skill = ''
if (!exists('SKILL.md')) fail('SKILL.md 不存在')
else {
  skill = read('SKILL.md')
  const lines = skill.split(/\r?\n/)
  if (lines[0].trim() !== '---') fail('SKILL.md 第一行必须是 ---')
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---')
  if (end < 0) fail('SKILL.md frontmatter 没有闭合的 ---')
  else {
    const fm = {}
    for (const line of lines.slice(1, end)) {
      const m = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
      if (m) fm[m[1]] = m[2]
    }
    if (!fm.name) fail('frontmatter 缺 name')
    else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fm.name)) fail(`frontmatter name 不是 kebab-case：${fm.name}`)
    else if (fm.name !== CONFIG.skillName) warn(`frontmatter name "${fm.name}" 与配置 "${CONFIG.skillName}" 不一致`)

    if (!fm.description) fail('frontmatter 缺 description')
    else {
      if (!fm.description.trim()) fail('description 为空')
      if (/: /.test(fm.description)) fail('description 含「半角冒号+空格」→ YAML 会解析失败，技能静默消失')
      if (/^[>|&*{[!%@`]/.test(fm.description)) fail('description 以 YAML 指示符开头，需要加引号或改写')
    }
    if (!fm.whenToUse) fail('frontmatter 缺 whenToUse（多数宿主用它做路由，DSH 不渲染但仍建议保留）')

    if (CONFIG.requireDirNameMatch && fm.name && basename(ROOT) !== fm.name)
      warn(`目录名 "${basename(ROOT)}" 与 name "${fm.name}" 不一致`)
  }
}

// 2. 必需文件 ───────────────────────────────────────────────────
for (const f of CONFIG.requiredFiles) if (!exists(f)) fail(`必需文件缺失：${f}`)

// 3. 相对引用可解析 ─────────────────────────────────────────────
const expandBraces = tok => {
  const m = /\{([^{}]+)\}/.exec(tok)
  if (!m) return [tok]
  const out = []
  for (const part of m[1].split(',')) {
    out.push(...expandBraces(tok.slice(0, m.index) + part.trim() + tok.slice(m.index + m[0].length)))
  }
  return out
}
const resolves = p => {
  if (exists(p)) return 'package'
  if (CONFIG.templateFallback && exists(join('templates', p))) return 'templates'
  return null
}

const referenced = new Set()
let refCount = 0
if (skill) {
  const tokens = [...skill.matchAll(/`([^`\n]+)`/g)].map(m => m[1].trim())
  for (const raw of tokens) {
    const tok = raw.replace(/[.,;:)）】]+$/, '')
    const isPrefix = CONFIG.refPrefixes.some(p => tok.startsWith(p))
    const isFile = CONFIG.refFiles.includes(tok)
    if (!isPrefix && !isFile) continue
    refCount++
    referenced.add(tok)

    for (const one of expandBraces(tok)) {
      if (one.endsWith('/*')) {
        const dir = one.slice(0, -2)
        const where = resolves(dir)
        if (!where) fail(`引用通配目录不存在：${one}`)
        else {
          const base = where === 'templates' ? join(ROOT, 'templates', dir) : join(ROOT, dir)
          if (!readdirSync(base).length) fail(`引用通配目录为空：${one}`)
        }
        continue
      }
      if (one.endsWith('/')) {
        if (!resolves(one)) fail(`引用目录不存在：${one}`)
        continue
      }
      if (!resolves(one)) fail(`引用文件不存在：${one}`)
    }
  }
}

// 4. 分册孤儿 ───────────────────────────────────────────────────
if (exists('references')) {
  const sheets = readdirSync(join(ROOT, 'references')).filter(f => f.endsWith('.md'))
  const orphans = sheets.filter(f => !referenced.has(`references/${f}`))
  if (orphans.length) warn(`有 ${orphans.length}/${sheets.length} 本分册没被 SKILL.md 点名：${orphans.join('、')}`)
}

// 5. tokens 预算 ────────────────────────────────────────────────
let tokens = 0
if (skill) {
  tokens = Math.round(Buffer.byteLength(skill, 'utf8') / 3.367)
  if (tokens > CONFIG.tokenBudget) {
    const msg = `SKILL.md ≈${tokens} tokens > 预算 ${CONFIG.tokenBudget}（超出 ${tokens - CONFIG.tokenBudget}）`
    if (tokens > CONFIG.tokenBudget * 1.15) fail(msg) // 超 15% 是硬失败；15% 以内只警告，给 P2 留缓冲
    else warn(msg)
  }
}

// 6. 信息泄漏 ───────────────────────────────────────────────────
if (skill) {
  const leaks = []
  const absPath = /(?<![A-Za-z])[A-Za-z]:\\[^\s`"'）)]+/g
  for (const m of skill.matchAll(absPath)) leaks.push(`绝对路径 ${m[0]}`)
  const secret = /(sk-[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,})/g
  for (const m of skill.matchAll(secret)) leaks.push(`疑似密钥 ${m[0].slice(0, 8)}…`)
  if (leaks.length) warn(`SKILL.md 含 ${leaks.length} 处可能的泄漏：${leaks.slice(0, 3).join('；')}`)
}

// 7. 阴性对照 ───────────────────────────────────────────────────
if (exists('selftest.mjs')) {
  // 只声明存在性；真正跑阴性对照由 P3 统一接入
} else {
  warn('无 selftest.mjs：本包的判据尚无阳性/阴性对照证明（P3 补）')
}

// ── 输出 ────────────────────────────────────────────────────────
const ok = m => console.log(`  ✅ ${m}`)
const bad = m => console.log(`  ❌ ${m}`)
const meh = m => console.log(`  ⚠️  ${m}`)

console.log(`\n[verify] ${basename(ROOT)}`)
console.log(`  检查：frontmatter / 必需文件(${CONFIG.requiredFiles.length}) / 引用(${refCount}) / 分册孤儿 / tokens / 泄漏 / 阴性对照`)
console.log(`  SKILL.md ≈${tokens} tokens（预算 ${CONFIG.tokenBudget}）\n`)

if (fails.length) { fails.forEach(bad) }
if (warns.length) { warns.forEach(meh) }
if (!fails.length && !warns.length) ok(`全部通过（${refCount} 条引用可解析）`)
else if (!fails.length) ok(`无失败项（${warns.length} 条待办，见上）`)

const code = fails.length + (STRICT ? warns.length : 0)
console.log(code ? `\n[verify] ❌ ${code} 个问题\n` : `\n[verify] ✅ 通过\n`)
process.exit(code)
