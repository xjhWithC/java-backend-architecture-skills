#!/usr/bin/env node
// ============================================================================
// scripts/gates/check_sql.mjs — SQL 门禁（select * / 逻辑删除漏条件）
//
// 用法：
//   node scripts/gates/check_sql.mjs              # 默认检查本工程根目录
//   node scripts/gates/check_sql.mjs --root <dir>
//
// 判据（对应 SKILL.md R8/R9）：
//   SQL1 禁止 `select *`（含 Java 注解 SQL 与 .sql/.xml 文件）
//   SQL2 Mapper 的 @Select 语句必须带 `deleted`（逻辑删除查询必带条件）
//
// 为什么注解 SQL 要单扫：MyBatis-Flex 的 BaseMapper 全字段查询也属于 R8，
// 这里先覆盖"写出来的 SQL"，门禁不假装能判一切（见技能 CHECKLIST 人工项）。
//
// 退出码：0 通过 / 1 有违规 / 2 没有可扫描文件（"扫到 0 个"绝不等于通过）。
// ============================================================================
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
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

if (!existsSync(ROOT)) {
  console.error(`[check_sql] 根目录不存在：${ROOT}`);
  process.exit(2);
}

const toRel = (full) => relative(ROOT, full).split('\\').join('/');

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

function lineOf(source, index) {
  return source.slice(0, index).split('\n').length;
}

/** 抽出 Java 源码里 @Select(...) 的 SQL 文本（支持文本块与普通字符串）。 */
function extractSelectStatements(source) {
  const statements = [];
  const annotation = /@Select\s*\(/g;
  let match;
  while ((match = annotation.exec(source)) !== null) {
    let cursor = match.index + match[0].length;
    while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
    if (source.startsWith('"""', cursor)) {
      const contentStart = cursor + 3;
      const contentEnd = source.indexOf('"""', contentStart);
      if (contentEnd < 0) break;
      statements.push({ sql: source.slice(contentStart, contentEnd), index: match.index });
      annotation.lastIndex = contentEnd + 3;
    } else if (source[cursor] === '"') {
      let cursorEnd = cursor + 1;
      let sql = '';
      while (cursorEnd < source.length && source[cursorEnd] !== '"') {
        if (source[cursorEnd] === '\\') {
          sql += source[cursorEnd + 1] ?? '';
          cursorEnd += 2;
          continue;
        }
        sql += source[cursorEnd];
        cursorEnd += 1;
      }
      statements.push({ sql, index: match.index });
      annotation.lastIndex = cursorEnd + 1;
    }
  }
  return statements;
}

const files = walk(ROOT);
const javaFiles = files.filter((file) => file.endsWith('.java'));
const sqlFiles = files.filter((file) => file.endsWith('.sql'));
const xmlFiles = files.filter((file) => file.endsWith('.xml'));

// ── SQL1：select * ─────────────────────────────────────────────────────────
// Java：只看 @Select 抽取出来的 SQL（注释/文档里出现 select * 是说明文字，不是违规）
// .sql / .xml：整文件扫描（mapper XML 里的 select 就是真的 SQL）
const selectStar = /\bselect\s+\*/gi;
for (const file of [...sqlFiles, ...xmlFiles]) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(selectStar)) {
    violations.push(`SQL1 ${toRel(file)}:${lineOf(source, match.index)} 出现 select *（R8：禁止全字段查询）`);
  }
}

// ── SQL1/SQL2：Mapper @Select 语句逐条扫描 ─────────────────────────────────
const SELECT_ANNOTATION = /@Select\s*\(/;
for (const file of javaFiles) {
  const source = readFileSync(file, 'utf8');
  if (!SELECT_ANNOTATION.test(source)) continue;
  for (const statement of extractSelectStatements(source)) {
    const sqlLower = statement.sql.toLowerCase();
    if (!sqlLower.includes('select')) continue;
    const line = lineOf(source, statement.index);
    if (/\bselect\s+\*/.test(sqlLower)) {
      violations.push(`SQL1 ${toRel(file)}:${line} @Select 出现 select *（R8：禁止全字段查询）`);
    }
    if (!sqlLower.includes('deleted')) {
      violations.push(`SQL2 ${toRel(file)}:${line} @Select 缺少 deleted 条件（R9：逻辑删除查询必带）`);
    }
  }
}

if (javaFiles.length + sqlFiles.length === 0) {
  console.error(`[check_sql] 根目录下扫描到 0 个 .java/.sql 文件（root=${ROOT}），拒绝当作通过。`);
  process.exit(2);
}

if (violations.length) {
  console.error(`[check_sql] ❌ SQL 门禁失败，共 ${violations.length} 项：`);
  for (const violation of violations) console.error(`  · ${violation}`);
  console.error('[check_sql] 修法：显式列字段；逻辑删除查询统一加 deleted = 0；改完重跑。');
  process.exit(1);
}

console.log(
  `[check_sql] ✅ SQL 门禁通过：扫描 ${javaFiles.length} 个 .java / ${sqlFiles.length} 个 .sql / ${xmlFiles.length} 个 .xml，无 select *，@Select 均带 deleted（root=${ROOT}）`,
);
