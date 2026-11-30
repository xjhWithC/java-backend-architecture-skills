#!/usr/bin/env node
// ============================================================================
// scripts/gates/check_all.mjs — 门禁聚合入口（一条命令跑完所有能机器判的）
//
// 用法：
//   node scripts/gates/check_all.mjs
//
// 分两层：
//   Node 层（本脚本真实执行）：结构门禁 + SQL 门禁 → 秒级、零依赖、CI 必跑；
//   Maven 层（打印命令，需 JDK 17 + 网络）：编译 / 单测 / ArchUnit / 依赖树 / 烟测。
//
// 为什么不替你把 mvnw 也跑了：
//   1) 首次要下载 Maven 与依赖，几十分钟，不适合当"改一行跑一次"的本地门禁；
//   2) 门禁脚本必须"只看静态事实"，把慢的、需要网络的留给 CI（见 RUNBOOK「门禁验收」）。
//
// 退出码：0 全绿 / 1 有门禁失败。
// ============================================================================
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const NODE_GATES = [
  ['结构门禁', 'check_structure.mjs'],
  ['SQL 门禁', 'check_sql.mjs'],
];

console.log('━━━ Node 层门禁（秒级，必须绿）━━━\n');
let failed = 0;
for (const [title, script] of NODE_GATES) {
  console.log(`▶ ${title}（scripts/gates/${script}）`);
  const result = spawnSync(process.execPath, [join(HERE, script), '--root', ROOT], {
    stdio: 'inherit',
    timeout: 60_000,
  });
  if (result.status !== 0) {
    failed += 1;
    console.log('');
  }
}

console.log('\n━━━ Maven 层门禁（需 JDK 17+，首次要下载依赖，建议在 CI 执行）━━━\n');
const win = process.platform === 'win32';
const prefix = win ? '.\\mvnw.cmd' : './mvnw';
const commands = [
  [`${prefix} -B -DskipTests package`, 'G1 编译 + 打包（0 error 才算过）'],
  [`${prefix} -B test`, 'G2 单测 / G3 ArchUnit（全绿才算过）'],
  [`${prefix} -B dependency:tree`, 'G5 依赖树（版本冲突排查）'],
  [`${prefix} -B dependency:analyze`, '依赖声明审计（可选，历史存量项目会有噪音）'],
];
for (const [command, note] of commands) {
  console.log(`  ${command.padEnd(44)} # ${note}`);
}

console.log('\nG6 烟测（启动后另开终端；Windows 用 curl.exe）：');
console.log('  java -jar __NAME__-starter/target/__NAME__-starter-__VERSION__.jar');
console.log('  curl http://127.0.0.1:8088/actuator/health');
console.log('  curl -X POST http://127.0.0.1:8088/api/v1/auth/login -H "Content-Type: application/json" -d "{\\"username\\":\\"admin\\",\\"password\\":\\"admin123\\"}"');
console.log('  curl "http://127.0.0.1:8088/api/v1/demos?page=1&size=10" -H "Authorization: Bearer <accessToken>"');

if (failed) {
  console.error(`\n❌ 门禁失败：${failed}/${NODE_GATES.length} 个 Node 门禁未通过（上方有具体违规项）。`);
  process.exit(1);
}
console.log('\n✅ Node 层门禁全绿。Maven 层命令请按顺序执行，并把结果贴进交付说明。');
