#!/usr/bin/env node
// ============================================================================
// scripts/gates/selftest.mjs — 门禁自证（门禁自己也要被门禁测）
//
// 为什么必须有它：一条"永远通过"的门禁看起来和真门禁一模一样，直到出事那天。
// 做法：给每条门禁两组人造夹具——
//   阴性对照（clean）：必须 exit 0，否则门禁在误伤，团队会把它关掉；
//   阳性对照（dirty）：必须 exit 1，且报出预期规则号，否则它是空转的。
// 另加一条：空目录必须非 0（"扫到 0 个文件"绝不许当成通过）。
//
// 用法：node scripts/gates/selftest.mjs [--json]
// ============================================================================
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATES = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(GATES, '..', '..');
const TMP = mkdtempSync(join(os.tmpdir(), 'java-gates-selftest-'));
const JSON_OUT = process.argv.includes('--json');

function writeFixture(name, files) {
  const root = join(TMP, name);
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return root;
}

function runGate(gate, root) {
  try {
    const stdout = execFileSync(process.execPath, [join(GATES, gate), '--root', root], {
      encoding: 'utf8',
      timeout: 30_000,
      // 显式 pipe stderr：夹具的"故意报错"不能污染自证输出
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out: stdout };
  } catch (error) {
    return {
      code: typeof error.status === 'number' ? error.status : 1,
      out: `${error.stdout ?? ''}${error.stderr ?? ''}`,
    };
  }
}

const GOOD_MAPPER = `import org.apache.ibatis.annotations.Select;

public interface OkMapper {
    @Select("""
            SELECT id, name FROM demo WHERE deleted = 0 AND id = #{id}
            """)
    Object findById(Long id);
}
`;

const CASES = [
  {
    gate: 'check_structure.mjs',
    title: '结构门禁',
    clean: { kind: 'project' },
    dirty: writeFixture('structure-dirty', {
      'pom.xml': '<project><modules></modules></project>\n',
      'README.md': '# 缺模块的工程\n',
    }),
    expect: 'STRUCT1',
  },
  {
    gate: 'check_sql.mjs',
    title: 'SQL 门禁',
    clean: { kind: 'project' },
    dirty: writeFixture('sql-select-star', {
      'src/main/java/com/example/demo/mapper/BadMapper.java': `import org.apache.ibatis.annotations.Select;

public interface BadMapper {
    @Select("SELECT * FROM demo WHERE deleted = 0")
    Object listAll();
}
`,
    }),
    expect: 'SQL1',
  },
  {
    gate: 'check_sql.mjs',
    title: 'SQL 门禁（逻辑删除漏条件）',
    clean: { kind: 'project' },
    dirty: writeFixture('sql-no-deleted', {
      'src/main/java/com/example/demo/mapper/BadMapper.java': `import org.apache.ibatis.annotations.Select;

public interface BadMapper {
    @Select("SELECT id, name FROM demo WHERE status = 1")
    Object listAll();
}
`,
    }),
    expect: 'SQL2',
  },
];

const EMPTY_ROOT = writeFixture('empty', { 'docs/readme.txt': 'no java here\n' });
const results = [];
let failures = 0;

for (const testCase of CASES) {
  const cleanRoot = testCase.clean.kind === 'project' ? PROJECT_ROOT : writeFixture(`${testCase.gate}-clean`, testCase.clean);
  const clean = runGate(testCase.gate, cleanRoot);
  const dirty = runGate(testCase.gate, testCase.dirty);

  const cleanOk = clean.code === 0;
  const dirtyOk = dirty.code === 1;
  const reported = dirty.out.includes(testCase.expect);

  if (!cleanOk || !dirtyOk || !reported) failures += 1;
  results.push({
    gate: testCase.gate,
    title: testCase.title,
    cleanOk,
    dirtyOk,
    reported,
    expect: testCase.expect,
    dirtyOut: dirty.out.split('\n').filter(Boolean).slice(0, 3).join(' | '),
    cleanOut: clean.out.split('\n').filter(Boolean).slice(0, 2).join(' | '),
  });
}

// 空目录必须非 0：防止"扫到 0 个文件 = 通过"这类空转
const emptyChecks = ['check_structure.mjs', 'check_sql.mjs'].map((gate) => {
  const result = runGate(gate, EMPTY_ROOT);
  const ok = result.code !== 0;
  if (!ok) failures += 1;
  return { gate, code: result.code, ok };
});

rmSync(TMP, { recursive: true, force: true });

if (JSON_OUT) {
  console.log(JSON.stringify({ results, emptyChecks, failures }, null, 2));
  process.exit(failures ? 1 : 0);
}

console.log('\n判据自证（每条门禁都要能被"写坏"弄红，也要能对"干净工程"放行）\n');
for (const result of results) {
  const ok = result.cleanOk && result.dirtyOk && result.reported;
  console.log(`${ok ? '✅' : '❌'} ${result.title}：阴性(应绿)=${result.cleanOk ? '绿' : '红'}  阳性(应红)=${result.dirtyOk ? '红' : '绿'}`);
  if (!result.cleanOk && result.cleanOut) console.log(`   ⚠ 阴性被误伤：${result.cleanOut}`);
  if (!result.reported) console.log(`   ⚠ 阳性未报出预期规则 ${result.expect}；实际输出：${result.dirtyOut}`);
}

console.log('\n空目录（扫到 0 个文件）必须非 0，不能当通过：');
for (const check of emptyChecks) {
  console.log(`  ${check.ok ? '✅' : '❌'} ${check.gate.padEnd(24)} 退出码 ${check.code}`);
}

if (failures) {
  console.error(`\n❌ 判据自证失败：${failures} 项不符合预期。`);
  console.error('   最常见原因：门禁被改宽了（永远绿），或规则号被删了（报不出预期）。');
  console.error('   修门禁，不要修夹具——夹具是"故意写坏的代码"，它必须红。\n');
  process.exit(1);
}

console.log(`\n✅ 判据自证通过：${CASES.length} 条门禁各有阴性/阳性对照，空目录不被误判为通过`);
console.log('   这说明这些门禁**有能力变红**，不是摆设。\n');
