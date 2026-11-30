---
name: java-backend-architecture
description: Java / Spring Boot 3 后端架构设计规则库（单体优先、可拆分）。提供四层两横切的分层与依赖方向、模块与包结构、统一契约与错误码、事务与数据访问纪律、认证授权与数据权限、缓存与异步与可观测性、测试与部署，以及 52 条踩过的坑。v2.0 自带可生成可运行多模块骨架的模板与脚手架。用于设计或改造 Java 后端服务、定分层与事务边界、做鉴权与越权防护、生成可运行的多模块骨架。
whenToUse: 用户要设计/改造/评审一个 Java 后端服务（Spring Boot 3 + MyBatis/MyBatis-Flex + MySQL + Redis），需要分层与模块划分、接口契约、事务边界、鉴权与越权防护、缓存与异步、可观测性、测试策略、部署与配置管理，或需要从零生成可运行的多模块骨架（scripts/scaffold.mjs）时。
version: 2.0.0
---

# Java 后端架构设计（规则库 + 可执行判据）

**是什么**：与具体业务无关的 Java 服务端架构规则库。默认形态是**模块化单体**（可拆分，但不先拆）。
**怎么用**：本文件 = 总纲；细节在 `references/`；评审用 `CHECKLIST.md`；上下文紧张读 `CONDENSED.md`。

**适用栈**：Spring Boot 3.5.x · Java 17/21 · MyBatis-Flex 或 MyBatis · MySQL 8 · Redis · Maven 多模块。

## 什么时候不要用

- **微服务拆分**：默认模块化单体。团队小于 15 人或各域发布节奏不冲突时不要拆——模块边界已经够用。
- **非 Spring Boot 3 栈**：Quarkus / Micronaut / 纯 Servlet / Vert.x 不在覆盖范围，分层与事务判据不能照搬。
- **没有 MySQL 或 Redis**：逻辑删除、缓存键、事务边界都假设这两者存在；换中间件要重写判据。
- **前端 / 移动端**：只覆盖服务端。

## 〇、v2.0 可执行层（跨机器可复现）

规则之外，本包自带**模板 + 脚手架 + 门禁 + 动作手册**，复制到任意电脑即可从零生成一个能构建、能启动、能测试的工程：

```bash
node scripts/scaffold.mjs --dir ../my-service --name my-service --title "我的服务" --dry   # 先看清单
node scripts/scaffold.mjs --dir ../my-service --name my-service --title "我的服务"          # 生成
cd ../my-service
./mvnw -B -DskipTests package        # Windows: .\mvnw.cmd；首次自动下载 Maven 与依赖
./mvnw -B test                       # ArchUnit + 集成测试
java -jar my-service-starter/target/my-service-starter-0.1.0.jar   # demo profile，H2，开箱即用
node scripts/gates/check_all.mjs     # 静态门禁；selftest.mjs 反例自证
```

| 文件 | 用途 |
|---|---|
| `templates/` + `scripts/scaffold.mjs` | 6 模块工程模板与生成器（manifest 驱动、`--dry`、默认不覆盖、占位符替换） |
| `scripts/doctor.mjs` | 新电脑体检：Node / JDK 17-21 / git / mvnw / 网络 |
| `RUNBOOK.md` | **动作顺序**：Windows/macOS/Linux 从零到跑通 + 故障排查 + 验收清单 |
| `DEPENDENCIES.md` | 依赖清单：坐标、版本、scope、用途、可选依赖、升级策略 |
| `PROMPT.md` | 目标模型没有技能机制时，整段粘给任意 AI 的开工指令卡 |

> 生成物是**骨架**：demo 域演示列表/分页/逻辑删除/接口级权限与 demo 账号登录，接真实业务时按 `references/` 替换；生成工程的 `scripts/gates/` 可被 CI 直接调用。

---

## 一、三条铁律

1. **依赖单向**：接入 → 应用 → 领域 → 基础设施。反向依赖一次，这个模块就再也测不了。
2. **事务在应用层，边界要短**：事务里不放远程调用、不放循环查库、不放等待。
3. **契约先于实现**：接口的入参、出参、错误码、幂等语义先定，再写 Service。

---

## 二、四层 + 两横切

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

**判据**：把 `infra` 换成一个内存实现，应用层测试能不能全绿？能 → 分层是对的。

---

## 三、模块结构（Maven）

```
project/
├─ pom.xml                     父 POM，dependencyManagement 统一版本
├─ xxx-common/                 无框架依赖：Result/异常/枚举/工具
├─ xxx-framework/              安全、Web、MyBatis、Redis、线程池、异常处理
├─ xxx-<域>-api/               DTO / VO / 枚举 / 错误码（只依赖 common）
├─ xxx-<域>-service/           实现（依赖本域 api + framework + infra）
└─ xxx-starter/                启动模块：Application + 配置 + 打包
```

| 规则 | 判据 |
|---|---|
| `-api` 不依赖 `-service` | 反编译/`mvn dependency:tree` 无环 |
| 域之间只通过 `-api` 依赖 | 跨域出现 `import com.x.other.service.*` 即违规 |
| `starter` 只做装配 | starter 里出现 `@Service` 就是放错层 |
| 一个域一个包 | `com.x.<域>.{controller,service,domain,mapper}` |

**v2.0 生成物对应**：`scripts/scaffold.mjs` 按上表生成 `<name>-common / <name>-framework / <name>-demo-api / <name>-demo-service / <name>-starter`（示例域 `demo`），新增业务域就按 `demo` 的两级模块复制。

**什么时候拆服务**：团队 >15 人且域的发布节奏互相阻塞时才拆。否则模块边界已经够用。

---

## 四、20 条硬规则

| # | 规则 | 判据 |
|---|---|---|
| R1 | Controller 方法 ≤15 行、无业务分支 | 代码评审 |
| R2 | 所有接口返回统一 `Result<T>` | `grep -r "return new" controller` 为空 |
| R3 | 错误码集中定义，禁止魔法数字 | 出现 `return Result.fail(5001,...)` 字面量即违规 |
| R4 | 入参必须校验（`@Valid` + 分组） | 每个 `@RequestBody` 都有 `@Valid` |
| R5 | 出参不暴露 Entity | Controller 返回类型里无 `@Table` 类 |
| R6 | 事务只在应用层，且方法 public | `@Transactional` 出现在 Controller/Mapper 即违规 |
| R7 | 事务内无远程调用 | 事务方法体内无 `client.*` |
| R8 | 禁止 `select *`（含 ORM 全字段查询） | 慢查询日志 + SQL 审查 |
| R9 | 逻辑删除统一 `deleted`，查询必带 | 所有查询有 `deleted = 0` |
| R10 | 并发更新走乐观锁或分布式锁 | 有 `version` 字段且更新带条件 |
| R11 | 写接口必须幂等（幂等键/唯一索引） | 重复提交只产生一条 |
| R12 | 分页必须服务端 + 上限 100 条 | `size <= 100` 校验 |
| R13 | 禁止 N+1 查询 | 循环体内无 Mapper 调用 |
| R14 | 时间用 `LocalDateTime`，统一时区 | 无 `Date`/`Timestamp` 业务字段 |
| R15 | 金额用 `BigDecimal`，指定 scale | 无 `double/float` 金额 |
| R16 | 缓存 key 有命名空间，空值也要缓存 | key 形如 `域:实体:id`，空值 TTL ≤5min |
| R17 | 线程池必须显式创建并命名 | 无 `Executors.newFixedThreadPool` |
| R18 | ThreadLocal/MDC 必须 `finally` 清理 | 异步线程里重新 set，不继承 |
| R19 | 日志不含手机号/身份证/密码/令牌 | 日志脱敏工具统一处理 |
| R20 | 健康检查 + 优雅停机 | `/actuator/health` 可用；`server.shutdown=graceful` |

---

## 五、分册索引

| 分册 | 何时读 | 一句话 |
|---|---|---|
| `references/architecture.md` | 起工程 / 划分层与模块 | 四层落地、包结构、依赖规则、拆分时机 |
| `references/api-contract.md` | 定接口 | 统一返回、错误码、分页、幂等、版本、OpenAPI |
| `references/data-and-transaction.md` | 写查询/事务 | 事务边界、N+1、逻辑删除、乐观锁、索引、批量 |
| `references/auth-and-security.md` | 接鉴权 | 无状态 JWT、过滤器链、权限双闸、数据范围、越权 |
| `references/cache-async-observability.md` | 加缓存/异步/监控 | key 规范、穿透雪崩、线程池、traceId、指标 |
| `references/testing-and-deploy.md` | 加测试/上线 | 测试金字塔、Testcontainers、配置分层、JVM/容器 |
| `references/pitfalls.md` | 出问题/评审 | 52 个坑：症状→根因→改法→怎么判 |
| `references/decisions.md` | 定结构 | 8 张决策卡 + ADR + 规模分档 + 反模式 |
| `RUNBOOK.md` | 要在新电脑真正跑起来 | 体检→生成→装依赖→起服务→门禁→排障 |
| `DEPENDENCIES.md` | 加依赖/升级 | 坐标、版本、scope、用途、可选依赖、升级策略 |
| `PROMPT.md` | 目标模型没有技能机制 | 整段粘给任意 AI 的开工指令卡 |
| `templates/` · `scripts/scaffold.mjs` | 从 0 建工程 | 6 模块模板 + 生成器；`--dry` 先看清单 |
| `CHECKLIST.md` | 每个任务开头 | 可复制勾选清单 |
| `CONDENSED.md` | 上下文短 | 一页速查 |

---

## 六、门禁（能机器判的别靠人）

| 门禁 | 命令 | 判据 |
|---|---|---|
| G1 编译 | `mvn -q -DskipTests compile` | 0 error |
| G2 单测 | `mvn test`；覆盖率走 `mvn -Pcoverage verify`（可选） | 全绿；覆盖率只统计 `service`/`domain` 两层，LINE ≥60%（阈值在 `pom.xml` 的 `coverage` profile 里）。**默认 `mvn test` 不跑覆盖率**——新工程测试少，一上来卡阈值只会逼人删门禁 |
| G3 架构 | ArchUnit 测试 | 无反向依赖、无跨域 service import（规则按 `..controller..`/`..service..`/`..mapper..`/`..api..` 通配，新增域自动纳入；`framework → 业务` 那条仍需手工加域） |
| G4 SQL | `node scripts/gates/check_sql.mjs`（生成工程内） | 无 `select *`；`@Select` **与 XML mapper 的 `<select>`** 都必须带 `deleted` 的**比较谓词**（`deleted = 0` / `in`），只投影 `deleted` 列不算；确需查已删除时写 `no-deleted: 原因` 豁免注释 |
| G5 依赖 | `mvn dependency:tree` + OWASP check | 无已知高危 CVE |
| G6 烟测 | `mvn spring-boot:run` + `/actuator/health` | UP，且启动日志无 error |
| G7 契约 | 需先把 springdoc 纳入模板（`DEPENDENCIES.md §4.2` 有坐标），把 `/v3/api-docs/**` 加进 `SecurityConfig` 白名单，再用 `openapi-diff` 或 `openapi-typescript` 生成物比对 | **未接入**：模板无 springdoc、白名单不含 `/v3/api-docs`、包内也没有前端 `types.ts` 基线。在接上之前它是人工项，别当成已通过的机器判据 |

> 生成工程自带 `scripts/gates/{check_structure,check_sql,check_all,selftest}.mjs`：静态门禁可一键跑，`selftest` 用违规 fixture 证明门禁会红。Maven 层门禁（G1/G2/G3/G6）用 `mvnw` 执行，命令见 `RUNBOOK.md`。

ArchUnit 关键规则（可直接抄）：

```java
@ArchTest static final ArchRule layers = layeredArchitecture().consideringAllDependencies()
    .layer("Controller").definedBy("..controller..")
    .layer("Service").definedBy("..service..")
    .layer("Domain").definedBy("..domain..")
    .layer("Infra").definedBy("..mapper..", "..client..", "..repository..")
    .whereLayer("Controller").mayNotBeAccessedByAnyLayer()
    .whereLayer("Service").mayOnlyBeAccessedByLayers("Controller")
    .whereLayer("Infra").mayOnlyBeAccessedByLayers("Service");
```

---

## 七、开工前判定基准

1. 团队**实际锁定版本**的 `pom.xml` 与 `dependency:tree`（不是记忆里的版本）；
2. 工程内同用途代码的既有写法（先 grep，禁止重复发明）；
3. 官方文档对应该版本的章节；
4. 外部博客/旧项目 —— 一律可疑，验证后才用。

**版本敏感清单**：

| 写法 | 事实 |
|---|---|
| `@Transactional` 同类调用 | 代理不生效，事务不开启 |
| `@Transactional` 标在 private 方法 | 不生效 |
| `@Transactional` 默认只回滚 `RuntimeException` | 受检异常不回滚，要 `rollbackFor = Exception.class` |
| `@Async` 同类调用 | 不生效（同上，代理问题） |
| `@Async` + `@Transactional` 同方法 | 异步线程里没有原事务，顺序也不保证 |
| Spring Boot 3 的 `javax.*` | 已全部换 `jakarta.*` |
| `spring.datasource.url` 少了 `serverTimezone` | 时间偏移 8 小时 |
| MyBatis 的 `#{}` 与 `${}` | `${}` 是字符串拼接，SQL 注入 |
| MyBatis-Flex `selectOne` 多条结果 | 抛异常，要 `limit 1` 或确认唯一 |
| `ThreadPoolTaskExecutor` 队列无界 | OOM，必须设容量 + 拒绝策略 |
| `@Scheduled` 多实例 | 每个实例都跑，要分布式锁或只在一台开 |

## 与其他技能的关系

- 不确定该用哪个包：先走 `arch-router`，跨栈任务按它给的顺序加载，**不要并行读两本**。
- 从零生成骨架并跑到第一道门禁：`arch-scaffold`。
- 评审现有工程：`arch-review`——它把本包的分册并行分给子代理，比顺序读便宜。
