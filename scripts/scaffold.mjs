#!/usr/bin/env node
// ============================================================================
// scripts/scaffold.mjs — 生成「Java / Spring Boot 3 多模块」可运行骨架（第 0 天脚手架）
//
// 用法（在任意目录执行，脚本自己找 templates/）：
//   node <技能目录>/scripts/scaffold.mjs --dir . --name demo-app --dry        # 先看清单，不写盘
//   node <技能目录>/scripts/scaffold.mjs --dir . --name demo-app              # 真生成（默认不覆盖）
//   node <技能目录>/scripts/scaffold.mjs --dir . --name demo-app --title "演示系统"
//   node <技能目录>/scripts/scaffold.mjs --dir . --name demo-app --force      # 覆盖同名文件
//   可选：--group com.example --package com.example.demoapp --version 0.1.0
//
// 设计说明（为什么不是"一大坨模板字符串"）：
//   生成物全部放在 `templates/` 下，**按真实路径一一对应**——能像读工程一样读、diff、改；
//   本脚本只做四件事：读 manifest → 路径/内容占位符替换 → 默认不覆盖地落地 → 打印下一步。
//   直接收益：模板里的反引号、`${}`、中文、XML 都不需要转义，"生成器的转义/编码事故"整类消掉。
//
// 三条边界（不假装自动化）：
//   1. 只生成**一个模块化单体工程**（多服务拆分不属于本技能默认范围）；
//   2. 不执行 mvnw 构建（首次要下载 Maven 与依赖，网络不可控）；由人按打印的顺序自证；
//   3. 不生成 .m2 缓存、不生成锁文件之外的伪造产物；模板即真源。
//
// 约束：只用 Node 标准库、跨平台、默认不覆盖、--dry 不写盘、拒绝路径逃逸。
// ============================================================================
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TPL_ROOT = join(HERE, '..', 'templates');
const MANIFEST_PATH = join(TPL_ROOT, '_manifest.json');

const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const argVal = (flag, fallback) => {
  const index = argv.indexOf(flag);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};

const USAGE = `用法：
  node scripts/scaffold.mjs --dir <目标目录> --name <工程名> [选项]

选项：
  --dir <dir>        生成到哪个目录（默认 .）
  --name <name>      工程名/模块前缀，小写字母开头，可含数字与短横线（默认 demo-app）
  --title <title>    工程标题（可中文，默认与 --name 相同；不能含 < > & 等 XML 元字符）
  --group <groupId>  Maven groupId（默认 com.example）
  --package <pkg>    Java 基础包名（默认 com.example.<名称去非字母数字后小写>）
  --version <ver>    工程版本（默认 0.1.0）
  --dry              只打印将生成的文件清单，不写盘
  --force            覆盖已存在的同名文件（默认跳过并提示）
  --help / -h        显示本帮助`;

const HELP = has('--help') || has('-h');
if (HELP) {
  console.log(USAGE);
  process.exit(0);
}

const DRY = has('--dry');
const FORCE = has('--force');
const TARGET_DIR = resolve(argVal('--dir', '.'));
const RAW_NAME = argVal('--name', 'demo-app');
const TITLE = String(argVal('--title', RAW_NAME)).trim();
const GROUP = argVal('--group', 'com.example').trim();
const RAW_PACKAGE = argVal('--package', '');
const VERSION = argVal('--version', '0.1.0').trim();

const DEFAULT_PACKAGE = `${GROUP}.${RAW_NAME.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`;
const PACKAGE = (RAW_PACKAGE || DEFAULT_PACKAGE).trim();

function die(message, code = 2) {
  console.error(`[scaffold] ❌ ${message}`);
  process.exit(code);
}

// ── 参数校验（宁可早失败，也不要生成一半）──────────────────────────────────
const NAME_RULE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
if (!NAME_RULE.test(RAW_NAME)) {
  die(`--name 不合法："${RAW_NAME}"。要求：小写字母开头，仅含小写字母/数字/短横线，如 demo-app。`);
}
if (!TITLE) {
  die('--title 不能为空');
}
if (/[<>&]/.test(TITLE)) {
  die(`--title 含 XML 元字符（< > &），会破坏 pom.xml。请改写，如 "演示系统"。`);
}
const JAVA_ID = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PACKAGE_RULE = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/;
if (!PACKAGE_RULE.test(GROUP)) {
  die(`--group 不是合法的 Java 包名："${GROUP}"（如 com.example）`);
}
if (!PACKAGE_RULE.test(PACKAGE)) {
  die(`--package 不是合法的 Java 包名："${PACKAGE}"（如 com.example.demoapp）`);
}
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(VERSION)) {
  die(`--version 不合法："${VERSION}"（如 0.1.0）`);
}

const VARS = {
  __NAME__: RAW_NAME,
  __TITLE__: TITLE,
  __GROUP__: GROUP,
  __PACKAGE__: PACKAGE,
  __PACKAGE_PATH__: PACKAGE.split('.').join('/'),
  __VERSION__: VERSION,
};
const TOKEN = /__NAME__|__TITLE__|__GROUP__|__PACKAGE_PATH__|__PACKAGE__|__VERSION__/g;
const render = (text) => text.replace(TOKEN, (token) => (token in VARS ? VARS[token] : token));

/** 安全相对路径：拒绝绝对路径、盘符、`..`、空段。 */
function safeRelative(rel, what) {
  if (typeof rel !== 'string' || rel.trim() === '') die(`${what} 是空路径`);
  if (rel.includes('\0')) die(`${what} 含非法字符（NUL）`);
  if (isAbsolute(rel) || /^[A-Za-z]:[\\/]/.test(rel)) die(`${what} 是绝对路径，拒绝：${rel}`);
  const segments = rel.split(/[\\/]+/);
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    die(`${what} 含非法路径段（空段/./..），拒绝：${rel}`);
  }
  return segments.join('/');
}

// ── 读 manifest（单一真源：哪些文件会被生成）──────────────────────────────
if (!existsSync(MANIFEST_PATH)) {
  die(`找不到清单：${MANIFEST_PATH}（本脚本必须在技能目录内运行）`);
}
let manifest;
try {
  manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8').replace(/^\uFEFF/, ''));
} catch (error) {
  die(`templates/_manifest.json 不是合法 JSON：${error.message}`);
}
const listed = manifest?.files;
if (!Array.isArray(listed) || listed.length === 0) {
  die('templates/_manifest.json 的 files 为空或不是数组');
}
if (new Set(listed).size !== listed.length) {
  die('templates/_manifest.json 的 files 有重复路径');
}

// 先全部读进内存并渲染：任何缺失/越界都在写盘**之前**暴露（避免生成一半的工程）
const planned = [];
const missing = [];
for (const rawRel of listed) {
  const rel = safeRelative(rawRel, 'manifest 模板路径');
  const source = join(TPL_ROOT, rel.split('/').join(sep));
  if (!existsSync(source)) {
    missing.push(rel);
    continue;
  }
  const outputRel = safeRelative(render(rel), '生成路径');
  const outputFull = resolve(TARGET_DIR, outputRel.split('/').join(sep));
  if (outputFull !== TARGET_DIR && !outputFull.startsWith(TARGET_DIR + sep)) {
    die(`生成路径逃逸出目标目录：${outputRel}`);
  }
  if (outputFull === TPL_ROOT || outputFull.startsWith(TPL_ROOT + sep)) {
    die(`生成路径落进了技能包 templates/：${outputFull}（拒绝覆盖模板自身）`);
  }
  planned.push({ rel: outputRel, outputFull, content: render(readFileSync(source, 'utf8')) });
}
if (missing.length > 0) {
  die(`模板缺失 ${missing.length} 个（manifest 与实际文件不一致）：\n  · ${missing.join('\n  · ')}`);
}

// ── 生成参数一览 ───────────────────────────────────────────────────────────
const displayDir = relative(process.cwd(), TARGET_DIR) || '.';
console.log(`\n[scaffold] 工程名 ${VARS.__NAME__} · 标题 ${VARS.__TITLE__} · group ${VARS.__GROUP__}`);
console.log(`[scaffold] 包名 ${VARS.__PACKAGE__} · 版本 ${VARS.__VERSION__} · 共 ${planned.length} 个文件`);
console.log(`[scaffold] 目标目录 ${TARGET_DIR}`);

// ── --dry：只打印清单 ──────────────────────────────────────────────────────
if (DRY) {
  console.log(`\n[dry] 将生成 ${planned.length} 个文件（未写盘）：\n`);
  for (const item of [...planned].sort((a, b) => a.rel.localeCompare(b.rel))) {
    const exists = existsSync(item.outputFull);
    console.log(`  ${exists && !FORCE ? '跳过(已存在) ' : '写入         '}${item.rel}`);
  }
  console.log('\n[dry] 未写入任何文件。去掉 --dry 才会真正落地。\n');
  process.exit(0);
}

// ── 落地：默认不覆盖，--force 才覆盖 ──────────────────────────────────────
const written = [];
const skipped = [];
for (const item of planned) {
  if (existsSync(item.outputFull) && !FORCE) {
    skipped.push(item.rel);
    continue;
  }
  mkdirSync(dirname(item.outputFull), { recursive: true });
  writeFileSync(item.outputFull, item.content, 'utf8');
  written.push(item.rel);
}

// macOS / Linux：给 mvnw 补执行位（Windows 无此概念，mvnw.cmd 直接执行）
if (process.platform !== 'win32') {
  for (const item of planned) {
    if (item.rel === 'mvnw' && existsSync(item.outputFull)) {
      try {
        chmodSync(item.outputFull, 0o755);
      } catch {
        // 某些文件系统（如挂载盘）不支持 chmod，不阻塞生成
      }
    }
  }
}

console.log(
  `\n[scaffold] ✅ 写入 ${written.length} 个文件` +
    (skipped.length ? `，跳过 ${skipped.length} 个已存在文件（默认不覆盖，--force 可覆盖）` : ''),
);
for (const rel of skipped) console.log(`  跳过(已存在) ${rel}`);

// 目录树：只打印两层，避免刷屏
function tree(dir, depth) {
  if (depth > 2) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === 'target' || entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    console.log('  '.repeat(depth) + (entry.isDirectory() ? '[dir] ' : '') + entry.name);
    if (entry.isDirectory()) tree(full, depth + 1);
  }
}
console.log('\n[scaffold] 目录（两层）：');
tree(TARGET_DIR, 1);

// ── 下一步（渲染后的真实命令）──────────────────────────────────────────────
const jarName = `${VARS.__NAME__}-starter-${VARS.__VERSION__}.jar`;
console.log('\n[scaffold] 下一步（按顺序，别跳步）：');
console.log(`  1) cd ${displayDir}`);
console.log('  2) 构建（首次会自动下载 Maven 3.9.9 与依赖）：');
console.log('       Windows PowerShell : .\\mvnw.cmd -B -DskipTests package');
console.log('       macOS / Linux      : ./mvnw -B -DskipTests package   # 首次可能要 chmod +x mvnw');
console.log(`  3) 启动（默认 profile=demo，H2 内存库，零外部依赖）：`);
console.log(`       java -jar ${VARS.__NAME__}-starter/target/${jarName}`);
console.log('  4) 验证（另开终端）：');
console.log('       curl http://127.0.0.1:8088/actuator/health');
console.log('       登录：POST /api/v1/auth/login  {"username":"admin","password":"admin123"}');
console.log('       分页：GET  /api/v1/demos?page=1&size=10  带 Authorization: Bearer <token>');
console.log('  5) 门禁：node scripts/gates/check_all.mjs && node scripts/gates/selftest.mjs');
console.log('  6) 测试：Windows .\\mvnw.cmd -B test ；macOS/Linux ./mvnw -B test');
console.log('\n  注意：demo 账号（admin/admin123）与 security.secret 仅用于本地开发；');
console.log('        上线前按 README「配置」与技能 RUNBOOK 替换。Java 需要 17 或 21。\n');
