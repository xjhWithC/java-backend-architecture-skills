#!/usr/bin/env node
// ============================================================================
// scripts/doctor.mjs — 环境体检（真跑，不猜）
//
// 用法：
//   node <技能目录>/scripts/doctor.mjs                 # 检查全部组件
//   node <技能目录>/scripts/doctor.mjs --root <dir>    # 指定"生成工程根目录"用于 mvnw 检查
//   node <技能目录>/scripts/doctor.mjs --json          # 机器可读（给 AI / CI 用）
//
// 检查项（三态：ok / warn / fail）：
//   必需：Node ≥ 20（仅脚手架用）、Java 17 或 21、生成工程内存在 mvnw/mvnw.cmd
//   建议：git（回滚/锁文件）、Maven 镜像网络可达（首次构建要下载）
//
// 退出码：缺任何**必需**项 → 1；否则 0（warn 不阻塞开工）。
// 设计约束：只用 Node 标准库、跨平台、每条命令带超时。
// ============================================================================
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const argVal = (flag, fallback) => {
  const index = argv.indexOf(flag);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};

const JSON_OUT = has('--json');
const ROOT = resolve(argVal('--root', process.cwd()));
const IS_WINDOWS = process.platform === 'win32';
const results = [];

function record(id, label, level, status, detail = '', version = '', hint = '') {
  results.push({ id, label, level, status, version, detail, hint });
}

function runCommand(command, args, timeout = 15_000) {
  try {
    const output = execFileSync(command, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout,
      // Windows 上 java/git 是 .exe 不需要 shell；这里保持一致、不用 shell
      shell: false,
    });
    return { ok: true, out: (output || '').trim() };
  } catch (error) {
    const out = `${error.stdout || ''}${error.stderr || ''}`.trim();
    return { ok: false, out };
  }
}

function pickVersion(text) {
  const match = /(\d+(?:\.\d+){0,3}(?:[-+][\w.]+)?)/.exec(text || '');
  return match ? match[1] : '';
}

// ── 1. Node（脚手架本身要 Node ≥ 20）───────────────────────────────────────
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor >= 20) {
  record('node', 'Node.js（仅脚手架）', 'required', 'ok', process.execPath, process.versions.node);
} else {
  record(
    'node',
    'Node.js（仅脚手架）',
    'required',
    'fail',
    `当前 v${process.versions.node}`,
    process.versions.node,
    '安装 Node ≥ 20（LTS）：https://nodejs.org/ ；或改用同事已生成的工程（构建只依赖 JDK）',
  );
}

// ── 2. Java 17 / 21 ─────────────────────────────────────────────────────────
function resolveJava() {
  if (process.env.JAVA_HOME) {
    const candidate = join(process.env.JAVA_HOME, 'bin', IS_WINDOWS ? 'java.exe' : 'java');
    if (existsSync(candidate)) return candidate;
  }
  return 'java';
}
const javaCommand = resolveJava();
const javaProbe = spawnSync(javaCommand, ['-version'], { encoding: 'utf8', timeout: 15_000 });
const javaOutput = `${javaProbe.stdout || ''}${javaProbe.stderr || ''}`;
const javaVersionMatch = /version "(\d+)(?:\.([\d.]+))?"/.exec(javaOutput);
if (javaProbe.error || javaVersionMatch === null) {
  record(
    'java',
    'JDK（构建/运行）',
    'required',
    'fail',
    javaProbe.error ? String(javaProbe.error.message) : 'java -version 无输出',
    '',
    '安装 JDK 17 或 21，并设置 JAVA_HOME 指向 JDK 安装目录（Windows 默认在 Program Files 下；macOS 可用 /usr/libexec/java_home）',
  );
} else {
  const javaMajor = Number(javaVersionMatch[1]) === 1 ? Number(javaVersionMatch[2].split('.')[0]) : Number(javaVersionMatch[1]);
  const version = pickVersion(javaOutput);
  if (javaMajor === 17 || javaMajor === 21) {
    record('java', 'JDK（构建/运行）', 'required', 'ok', `${javaCommand}（major ${javaMajor}）`, version);
  } else if (javaMajor >= 17) {
    record(
      'java',
      'JDK（构建/运行）',
      'required',
      'warn',
      `${javaCommand}（major ${javaMajor}，骨架只验证过 17/21）`,
      version,
      '优先用 JDK 17 或 21 复现问题，再排查差异',
    );
  } else {
    record(
      'java',
      'JDK（构建/运行）',
      'required',
      'fail',
      `${javaCommand}（major ${javaMajor}，过低）`,
      version,
      '安装 JDK 17 或 21（Spring Boot 3.5 不支持更低版本）',
    );
  }
}

// ── 3. git（建议）───────────────────────────────────────────────────────────
const gitProbe = runCommand('git', ['--version']);
if (gitProbe.ok) {
  record('git', 'git（建议）', 'recommended', 'ok', gitProbe.out, pickVersion(gitProbe.out));
} else {
  record('git', 'git（建议）', 'recommended', 'warn', '未找到 git', '', '安装 git 以便回滚与提交（不阻塞构建）');
}

// ── 4. Maven Wrapper（在生成工程内才要求）───────────────────────────────────
const hasPom = existsSync(join(ROOT, 'pom.xml'));
if (!hasPom) {
  record('mvnw', 'Maven Wrapper', 'optional', 'ok', `不在生成工程内（${ROOT} 无 pom.xml），跳过`);
} else {
  const wrapper = IS_WINDOWS ? join(ROOT, 'mvnw.cmd') : join(ROOT, 'mvnw');
  const fallbackWrapper = IS_WINDOWS ? join(ROOT, 'mvnw') : join(ROOT, 'mvnw.cmd');
  if (existsSync(wrapper) || existsSync(fallbackWrapper)) {
    record('mvnw', 'Maven Wrapper', 'required', 'ok', existsSync(wrapper) ? wrapper : fallbackWrapper);
  } else {
    record(
      'mvnw',
      'Maven Wrapper',
      'required',
      'fail',
      `${ROOT} 有 pom.xml 但没有 mvnw/mvnw.cmd`,
      '',
      '从技能脚手架重新生成工程，或补 .mvn/wrapper 与 mvnw 脚本（见 RUNBOOK「wrapper 下载失败」）',
    );
  }
}

// ── 5. 网络（建议）：首次构建要下载 Maven 与依赖 ────────────────────────────
function probe(url) {
  return new Promise((resolveProbe) => {
    let settled = false;
    const done = (value) => {
      if (!settled) {
        settled = true;
        resolveProbe(value);
      }
    };
    try {
      const request = https.request(url, { method: 'HEAD', timeout: 4000 }, (response) => {
        response.resume();
        done(response.statusCode !== undefined && response.statusCode < 500);
      });
      request.on('timeout', () => {
        request.destroy();
        done(false);
      });
      request.on('error', () => done(false));
      request.end();
    } catch {
      done(false);
    }
  });
}

const mirrors = [
  ['aliyun 公共仓库', 'https://maven.aliyun.com/repository/public/'],
  ['Maven Central', 'https://repo.maven.apache.org/maven2/'],
];
const mirrorResults = await Promise.all(mirrors.map(([label, url]) => probe(url).then((ok) => ({ label, url, ok }))));
const reachable = mirrorResults.filter((mirror) => mirror.ok);
if (reachable.length > 0) {
  record(
    'network',
    'Maven 仓库网络（建议）',
    'recommended',
    'ok',
    reachable.map((mirror) => `${mirror.label} ✅`).join(' · '),
  );
} else {
  record(
    'network',
    'Maven 仓库网络（建议）',
    'recommended',
    'warn',
    'aliyun / Maven Central 均不可达或超时（4s）',
    '',
    '检查代理/防火墙；或让同事把 ~/.m2/repository 拷来后离线构建',
  );
}

// ── 汇总 ────────────────────────────────────────────────────────────────────
const requiredFails = results.filter((item) => item.level === 'required' && item.status === 'fail');
const warnCount = results.filter((item) => item.status === 'warn').length;

if (JSON_OUT) {
  console.log(
    JSON.stringify(
      {
        ok: requiredFails.length === 0,
        root: ROOT,
        platform: `${process.platform}/${process.arch}`,
        node: process.versions.node,
        checks: results,
        summary: { requiredFails: requiredFails.length, warns: warnCount },
      },
      null,
      2,
    ),
  );
} else {
  const icon = { ok: '✅', warn: '⚠️ ', fail: '❌' };
  console.log(`\n环境体检 · ${process.platform}/${process.arch} · Node ${process.versions.node}`);
  console.log(`工程根目录：${ROOT}\n`);
  for (const item of results) {
    console.log(`${icon[item.status]} ${item.id.padEnd(9)} ${item.label}`);
    if (item.version) console.log(`   ${' '.repeat(11)}版本 ${item.version}${item.detail ? ' ｜ ' + item.detail : ''}`);
    else if (item.detail) console.log(`   ${' '.repeat(11)}${item.detail}`);
    if (item.hint) console.log(`   ${' '.repeat(11)}→ ${item.hint}`);
  }
  console.log('\n── 结论 ──');
  if (requiredFails.length > 0) {
    console.log(`❌ 必需项缺 ${requiredFails.length} 项：${requiredFails.map((item) => item.id).join(', ')}`);
    console.log('   按上面的 → 提示补齐，然后**重跑本脚本**自证（不要凭"我记得装过"）。\n');
  } else {
    console.log(`✅ 必需项齐全${warnCount ? `（${warnCount} 项建议项待处理，不阻塞开工）` : ''}。\n`);
  }
}

process.exit(requiredFails.length > 0 ? 1 : 0);
