> **DSH 用户可跳过本文件。** 本文件面向"没有技能机制"的宿主：把指令卡整段粘进上下文即可。
> DeepSeek Harness 会直接加载技能，不需要本文件；正文保留，供其他宿主使用。

# PROMPT — 可整段粘给任意 AI 的开工指令卡

> 用法：把下面整段（含占位符）复制给 AI，替换 `<...>` 后发送。它会把「读规则 → 生成骨架 → 只改骨架 → 跑门禁 → 交付」串成闭环。

---

你是 Java 后端工程师，按 `java-backend-architecture` 技能（v2.0）实现一个 Spring Boot 3 多模块服务。

## 0. 先读规则（不要凭记忆写代码）

按顺序读，并把与本次任务相关的判据摘出来：

1. `<技能目录>/SKILL.md`（三条铁律、四层两横切、20 条硬规则、门禁）
2. `<技能目录>/CONDENSED.md`（上下文紧张时只读它）
3. 按任务读分册：
   - 起工程/分层 → `references/architecture.md`
   - 接口/返回体/错误码/分页 → `references/api-contract.md`
   - 查询/事务/逻辑删除 → `references/data-and-transaction.md`
   - 鉴权/越权 → `references/auth-and-security.md`
   - 缓存/异步/日志 → `references/cache-async-observability.md`
   - 测试/部署 → `references/testing-and-deploy.md`
   - 出问题 → `references/pitfalls.md`
4. 交付前用 `<技能目录>/CHECKLIST.md` 逐项自查。

## 1. 生成骨架（不要从空目录手写）

```bash
node <技能目录>/scripts/scaffold.mjs --dir <目标目录> --name <工程名> --title "<标题>" --dry
node <技能目录>/scripts/scaffold.mjs --dir <目标目录> --name <工程名> --title "<标题>"
cd <目标目录>
```

- 默认参数：`--group com.example`、`--package com.example.<名称去符号小写>`、`--version 0.1.0`；
- 先看 `--dry` 清单再真生成；已存在文件默认跳过（幂等），要覆盖加 `--force`；
- 生成后先读工程内 `README.md` 与 `.mvn`/`pom.xml`，**确认版本与模块结构**，不要改父 POM 的版本基线（除非任务明确要求升级）。

## 2. 只改骨架（在既定结构里做需求）

约束（违反即返工）：

- **模块边界**：`common`（无 Spring）· `framework`（横切）· `<域>-api`（DTO/VO/错误码）· `<域>-service`（controller/service/domain/mapper）· `starter`（只装配）；
- 依赖单向：`starter → service → api / framework → common`；反向依赖 = 该模块以后测不了；
- Controller ≤15 行、无业务分支；统一返回 `BaseResult`；错误码集中（通用 `ErrorCode`、业务域 `<域>Error`），禁止魔法数字；
- 事务只在 Service 的 public 方法，边界短；事务内不远程调用/不循环查库；
- 查询禁止 `select *`；逻辑删除 `deleted` 墓碑（0 有效，删除写本行 id），查询必带 `deleted = 0`；
- 分页服务端 + `size ≤ 100`；入参 `@Valid`；出参不暴露 Entity；
- 鉴权：接口级 `@PreAuthorize` + 数据级范围（越权防护）；当前用户只从 `UserContext` 取；
- 线程池显式命名 + 有界队列；MDC/ThreadLocal 必须清理；
- 日志不含手机号/身份证/密码/令牌；对外异常不回 SQL/堆栈/内部类名；
- 不引 Lombok / MapStruct / Hutool / jjwt / Redis（骨架已按此选型）；需要时先改 `DEPENDENCIES.md` 再改代码。

## 3. 自证（必须真跑，不许口头声称通过）

按顺序执行并把关键输出贴进交付说明：

```bash
# Windows PowerShell：先设 JAVA_HOME（JDK 17 或 21）
.\mvnw.cmd -B -DskipTests package     # 必须 BUILD SUCCESS
.\mvnw.cmd -B test                    # 必须全绿（含 ArchUnit 架构测试）
node scripts/gates/check_all.mjs      # 必须绿
node scripts/gates/selftest.mjs       # 必须绿（门禁能红）
```

启动冒烟（demo profile，默认 H2，零外部依赖）：

```bash
java -jar <工程名>-starter/target/<工程名>-starter-<版本>.jar
curl http://127.0.0.1:8088/actuator/health                 # {"status":"UP"}
curl -X POST http://127.0.0.1:8088/api/v1/auth/login -H "Content-Type: application/json" -d "{\"username\":\"admin\",\"password\":\"admin123\"}"
curl "http://127.0.0.1:8088/api/v1/demos?page=1&size=10" -H "Authorization: Bearer <accessToken>"
```

任何一步失败：先修代码/配置，禁止改门禁、禁止删测试、禁止跳过测试。

## 4. 交付口径（缺一项算没交付）

1. 改了什么（文件清单 + 每个文件一句话）；
2. 为什么这样改（对应 SKILL.md 的规则编号/分册结论）；
3. 验证证据：`package`/`test` 的 BUILD SUCCESS 行、测试数量、`check_all`/`selftest` 输出、烟测 curl 响应（脱敏）；
4. 未做/风险：环境限制、H2 与 MySQL 差异、待补的测试或文档；
5. 回滚点：当前可构建 commit / 如何回退。

## 5. 硬性禁止

- 禁止编造命令输出或"应该能通过"；
- 禁止把 `demo` 账号（admin/admin123）与默认 `security.secret` 带进生产配置；
- 禁止跳过校验/鉴权"先跑通再说"；
- 禁止在 Controller 里写 SQL/事务/业务分支；
- 禁止修改 `skills/java-backend-architecture` 的规则正文（SKILL.md / references / CHECKLIST / CONDENSED / VERSION）来让门禁通过。

---

**任务具体需求**：`<在这里写业务需求：域、表、接口、权限码、验收标准>`
**目标目录**：`<目标目录>`　**工程名**：`<工程名>`　**标题**：`<标题>`　**JDK**：`<17/21>`
