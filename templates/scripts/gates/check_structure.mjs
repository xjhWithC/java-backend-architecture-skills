#!/usr/bin/env node
// ============================================================================
// scripts/gates/check_structure.mjs — 结构门禁（生成物是否齐全）
//
// 用法：
//   node scripts/gates/check_structure.mjs             # 默认检查本工程根目录
//   node scripts/gates/check_structure.mjs --root <dir>
//
// 判据（能机器判的别靠人）：
//   STRUCT1 根文件齐全（pom / mvnw / README / docker-compose / .env.example ...）
//   STRUCT2 五个模块目录与 pom 齐全，且父 POM 的 <modules> 真实声明（否则 build 直接漏模块）
//   STRUCT3 每个模块的关键源码/配置/测试按文件名齐全
//
// 退出码：0 通过 / 1 有违规 / 2 参数或根目录错误。
// 只用 Node 标准库；跨平台（Windows / macOS / Linux）。
// ============================================================================
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const argVal = (flag, fallback) => {
  const index = argv.indexOf(flag);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};

const ROOT = resolve(argVal('--root', join(HERE, '..', '..')));
const SKIP_DIRS = new Set(['target', 'node_modules', '.git', '.mvn', '.idea', '.vscode', '.tmp-gates']);
const violations = [];
const fail = (rule, message) => violations.push(`${rule} ${message}`);

if (!existsSync(ROOT)) {
  console.error(`[structure] 根目录不存在：${ROOT}`);
  process.exit(2);
}

function walk(dir, acc = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full, acc);
    } else {
      acc.push(full);
    }
  }
  return acc;
}

function basenamesUnder(dir) {
  if (!existsSync(dir)) return new Set();
  return new Set(walk(dir).map((full) => basename(full)));
}

// ── STRUCT1 根文件 ──────────────────────────────────────────────────────────
const ROOT_FILES = [
  'pom.xml',
  'mvnw',
  'mvnw.cmd',
  '.mvn/wrapper/maven-wrapper.properties',
  '.gitignore',
  '.editorconfig',
  'README.md',
  'docker-compose.yml',
  '.env.example',
];
for (const rel of ROOT_FILES) {
  if (!existsSync(join(ROOT, rel))) fail('STRUCT1', `缺少根文件 ${rel}`);
}

// ── STRUCT2 模块与父 POM 声明 ──────────────────────────────────────────────
const MODULES = [
  '__NAME__-common',
  '__NAME__-framework',
  '__NAME__-demo-api',
  '__NAME__-demo-service',
  '__NAME__-starter',
];
const parentPomPath = join(ROOT, 'pom.xml');
const parentPom = existsSync(parentPomPath) ? readFileSync(parentPomPath, 'utf8') : '';
for (const module of MODULES) {
  if (!existsSync(join(ROOT, module, 'pom.xml'))) {
    fail('STRUCT2', `模块 ${module}/pom.xml 不存在`);
  }
  if (!parentPom.includes(`<module>${module}</module>`)) {
    fail('STRUCT2', `父 POM 的 <modules> 未声明 ${module}`);
  }
}

// ── STRUCT3 各模块关键文件 ─────────────────────────────────────────────────
const REQUIRED_FILES = {
  '__NAME__-common': [
    'BaseResult.java',
    'PageResult.java',
    'PageQuery.java',
    'CodedError.java',
    'ErrorCode.java',
    'BusinessException.java',
  ],
  '__NAME__-framework': [
    'GlobalExceptionHandler.java',
    'TraceFilter.java',
    'CorsConfig.java',
    'SecurityConfig.java',
    'SecurityProperties.java',
    'JwtService.java',
    'LoginUser.java',
    'UserContext.java',
    'AuthController.java',
    'AuthService.java',
    'CacheService.java',
    'CacheKeys.java',
    'ThreadPoolConfig.java',
  ],
  '__NAME__-demo-api': ['DemoQuery.java', 'DemoSaveDTO.java', 'DemoVO.java', 'DemoError.java'],
  '__NAME__-demo-service': ['Demo.java', 'DemoMapper.java', 'DemoService.java', 'DemoController.java'],
  '__NAME__-starter': [
    'Application.java',
    'application.yml',
    'application-demo.yml',
    'application-local.yml',
    'V1__demo.sql',
    'schema.sql',
    'data.sql',
    'ArchitectureTest.java',
    'ApplicationBootTest.java',
  ],
};

let requiredCount = 0;
for (const [module, files] of Object.entries(REQUIRED_FILES)) {
  const present = basenamesUnder(join(ROOT, module));
  for (const file of files) {
    requiredCount += 1;
    if (!present.has(file)) fail('STRUCT3', `${module} 缺少关键文件 ${file}`);
  }
}

// 门禁自身也要在（防止有人删了脚本却以为门禁还在跑）
for (const gate of ['check_structure.mjs', 'check_sql.mjs', 'check_all.mjs', 'selftest.mjs']) {
  if (!existsSync(join(ROOT, 'scripts', 'gates', gate))) fail('STRUCT3', `缺少门禁脚本 scripts/gates/${gate}`);
}

// ── 汇总 ────────────────────────────────────────────────────────────────────
if (violations.length) {
  console.error(`[structure] ❌ 结构门禁失败，共 ${violations.length} 项：`);
  for (const violation of violations) console.error(`  · ${violation}`);
  console.error('[structure] 修法：从技能脚手架重新生成缺失文件，或手工补齐后重跑。');
  process.exit(1);
}

console.log(
  `[structure] ✅ 结构门禁通过：${MODULES.length} 个模块 / ${requiredCount} 个关键文件 / ${ROOT_FILES.length} 个根文件（root=${ROOT}）`,
);
