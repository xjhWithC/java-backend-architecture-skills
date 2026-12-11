# Java 后端架构设计 · java-backend-architecture

> 与业务无关的 **Spring Boot 3 服务端架构规则库**：默认模块化单体（可拆，但不先拆），规则全部落成能跑的判据。

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <img alt="Skill" src="https://img.shields.io/badge/format-AI%20Skill-6f42c1">
  <img alt="Version" src="https://img.shields.io/badge/version-2.0.0-informational">
  <img alt="Java" src="https://img.shields.io/badge/Java-17%20%2F%2021-orange">
  <img alt="Spring Boot" src="https://img.shields.io/badge/Spring%20Boot-3.5.x-6DB33F">
</p>

## 这是什么

一个可以直接被 AI 编程助手加载的 **Skill**（`SKILL.md` + 分册 + 脚本 + 模板），也可以纯当一份架构规范读。

它回答三个问题：

1. **分层怎么切**：四层 + 两横切，依赖只能单向。
2. **边界怎么定**：事务在哪、契约长什么样、鉴权与数据权限放哪、缓存键怎么起。
3. **怎么证明做对了**：20 条硬规则每条都有判据；门禁脚本能跑；脚手架生成的工程开箱能构建、能启动、能测试。

配套 v2.0 可执行层：**模板 + 脚手架 + 门禁 + 动作手册**，复制到任意电脑即可从零生成一个 6 模块、能 `mvnw package`、能 `mvnw test` 的工程。

## 技术栈（已验证基线）

| 层 | 固定 | 说明 |
|---|---|---|
| 框架 | **Spring Boot 3.5.x** | Jakarta EE 9+，不覆盖 Spring Boot 2 |
| 语言 | **Java 17 / 21** | 生成物默认 17，可用 21 |
| 持久化 | **MyBatis-Flex 或 MyBatis** | 二选一，判据不依赖具体 ORM |
| 数据库 | **MySQL 8** | 逻辑删除、乐观锁、分页都以此为前提 |
| 缓存 | **Redis** | 缓存键命名与失效策略在 `references/cache-async-observability.md` |
| 构建 | **Maven 多模块** | 自带 `mvnw`（含 wrapper 配置，首次自动下载） |
| 安全 | **Spring Security + JWT** | 接口级权限 + 数据范围两道闸 |
| 文档 | **springdoc-openapi** | `/v3/api-docs` 白名单在门禁里 |
| 测试 | **JUnit 5 + ArchUnit** | 分层规则用 ArchUnit 固化，架构漂移直接红 |
| 本地依赖 | **Docker Compose** | MySQL / Redis 一键起；demo profile 用 H2 免依赖启动 |

## 架构

### 四层 + 两横切

```
┌───────────────────────────────────────────────────────┐
│ 接入层  Controller / Filter / Advice / DTO 校验        │
├───────────────────────────────────────────────────────┤
│ 应用层  Service（编排、事务、幂等、权限判定）            │
├───────────────────────────────────────────────────────┤
│ 领域层  Entity / 值对象 / 领域服务 / 业务规则            │
├───────────────────────────────────────────────────────┤
│ 基础设施 Mapper / Repository / 外部客户端 / 缓存         │
└───────────────────────────────────────────────────────┘
   横切：security（认证/授权/数据范围）· observability（日志/指标/追踪）
```

| 层 | 能做什么 | 禁止 |
|---|---|---|
| 接入 | 参数绑定、校验、转换、调应用层 | 写 SQL、开事务、写业务分支 |
| 应用 | 编排、事务、幂等、权限判定、发事件 | 拼 SQL、直接调 HTTP 客户端（要走 infra 接口） |
| 领域 | 实体、规则、状态机、计算 | 依赖 Spring Web、依赖 Mapper |
| 基础设施 | 持久化、外部调用、缓存实现 | 含业务判断 |

**判据**：把 infra 换成内存实现，应用层测试还能全绿 → 分层是对的。

### 六模块（Maven）

```
project/
├─ pom.xml                父 POM，dependencyManagement 统一版本
├─ xxx-common/            无框架依赖：Result / 异常 / 枚举 / 工具
├─ xxx-framework/         安全、Web、MyBatis、Redis、线程池、异常处理
├─ xxx-<域>-api/          DTO / VO / 枚举 / 错误码（只依赖 common）
├─ xxx-<域>-service/      实现（依赖本域 api + framework + infra）
└─ xxx-starter/           启动模块：Application + 配置 + 打包
```

硬约束：`-api` 不依赖 `-service`；域之间只通过 `-api` 依赖；`starter` 只做装配（出现 `@Service` 就是放错层）。

**什么时候拆服务**：团队 >15 人且各域发布节奏互相阻塞时才拆；否则模块边界已经够用。

## 特点

- **规则可执行**：20 条硬规则每条都写了判据（`grep` 能查的、ArchUnit 能断言的、门禁能跑的），不是"建议遵守"。
- **52 个真实踩坑**：按事务 / 数据访问 / 缓存 / 并发异步 / 契约 / 安全 / 启动配置 / 可观测分 8 族，每条是「症状 → 根因 → 改法 → 怎么判」。
- **从零可跑**：`scaffold.mjs` 生成 6 模块骨架；demo profile 用 H2 起服务，不需要先装 MySQL。
- **门禁能自证**：`selftest.mjs` 会故意制造违规，证明每条门禁真的会红——改门禁让它变宽等于关掉门禁。
- **统一契约**：`Result<T>` + 集中错误码 + `PageQuery/PageResult`，避免每个 Controller 一套返回。
- **鉴权双闸**：接口级权限（谁能调）+ 数据范围（能看见谁的数据），越权用例在分册里逐条列。
- **可移植**：脚本只用 Node 标准库，不写死盘符 / 用户名 / 绝对路径（`verify.mjs` 会检查）。
- **评审友好**：`CHECKLIST.md` 可复制勾选，结论必须指到文件与行号；`CONDENSED.md` 一页速查可整页粘进任意模型。

## 快速开始

需要 Node ≥ 18（脚本零依赖）、JDK 17/21、Git。

```bash
# 1. 体检（FAIL=0 再往下）
node scripts/doctor.mjs

# 2. 先看要生成什么
node scripts/scaffold.mjs --dir ../my-service --name my-service --title "我的服务" --dry

# 3. 生成工程
node scripts/scaffold.mjs --dir ../my-service --name my-service --title "我的服务"
cd ../my-service

# 4. 构建 + 测试 + 启动（demo profile，H2，开箱即用）
./mvnw -B -DskipTests package
./mvnw -B test
java -jar my-service-starter/target/my-service-starter-0.1.0.jar

# 5. 静态门禁（可直接被 CI 调用）
node scripts/gates/check_all.mjs
node scripts/gates/selftest.mjs      # 反例自证：证明门禁会红
```

Windows 用 `.\mvnw.cmd`；首次构建会自动下载 Maven 与依赖。

## 仓库结构

| 路径 | 作用 |
|---|---|
| `SKILL.md` | 总纲：三铁律、四层两横切、模块结构、20 条硬规则、流水线、门禁 |
| `references/` | 8 个分册：架构 / 契约 / 事务 / 鉴权 / 缓存异步可观测 / 测试部署 / 踩坑 / 决策 |
| `templates/` | 6 模块工程模板（纯文本，可读可 diff） |
| `scripts/scaffold.mjs` | 生成器：manifest 驱动、`--dry`、默认不覆盖、占位符替换 |
| `scripts/doctor.mjs` | 体检：Node / JDK / git / mvnw / 网络 |
| `verify.mjs` | 技能包自检（frontmatter、相对路径、可移植性、文件齐全） |
| `RUNBOOK.md` | 动作顺序：Windows/macOS/Linux 从零到跑通 + 故障排查 |
| `DEPENDENCIES.md` | 依赖清单：坐标、版本、scope、用途、升级策略 |
| `CHECKLIST.md` / `CONDENSED.md` / `PROMPT.md` | 评审清单 / 一页速查 / 无技能机制时的指令卡 |
| `VERSION` | 版本号（与 `SKILL.md` frontmatter 对账） |

## 作为 AI Skill 安装

```bash
git clone https://github.com/xjhWithC/java-backend-architecture-skills.git \
  ~/.agents/skills/java-backend-architecture

# 或放进具体工程：<项目>/.claude/skills/ 、<项目>/.agents/skills/
node ~/.agents/skills/java-backend-architecture/verify.mjs   # 装完先自检
```

技能没出现，多半是 frontmatter 解析失败，先跑 `node verify.mjs`。
目标模型没有技能机制时：把 `PROMPT.md` 整段粘进上下文，或只贴 `CONDENSED.md`。

## 适用与边界

**适用**：Spring Boot 3 单体服务、需要模块化边界的多域后端、接手别人的 Java 工程做体检、给 AI 定后端开发规矩。

**不适用**：Quarkus / Micronaut / 纯 Servlet / Vert.x（分层与事务判据不能照搬）；没有 MySQL 或 Redis（逻辑删除、缓存键、事务边界都假设它们存在）；微服务拆分设计（本包默认单体优先）；前端与移动端。

## 相关技能（同系列）

| Skill | 技术栈 | 解决什么 |
|---|---|---|
| [kotlin-kmp-android-skills](https://github.com/xjhWithC/kotlin-kmp-android-skills) | Kotlin · Compose · KMP | 纯 Kotlin 安卓 0→1、共享层与设备门禁 |
| [pc-react-architecture-skills](https://github.com/xjhWithC/pc-react-architecture-skills) | React 18 · TS · Vite · AntD 5 | PC 后台/门户的 React 架构与状态分工 |
| [pc-vue-architecture-skills](https://github.com/xjhWithC/pc-vue-architecture-skills) | Vue 3 · Pinia · Vite · Element Plus | PC 后台/门户的 Vue3 架构与门禁 |
| [rn-android-app-skills](https://github.com/xjhWithC/rn-android-app-skills) | React Native 0.81 | RN 安卓 0→1 与 release 交付 |
| [vue-flutter-translate-skills](https://github.com/xjhWithC/vue-flutter-translate-skills) | Vue3 → Flutter · 四端 | 逐页翻译成 Flutter（H5/Android/iOS/鸿蒙） |

## 许可证

[MIT](LICENSE) —— 可商用、可修改、可再分发，保留版权声明即可。
