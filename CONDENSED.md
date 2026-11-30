# 一页速查（上下文紧张时只读这一页）

## 三铁律
1. 依赖单向：接入 → 应用 → 领域 → 基础设施。
2. 事务在应用层，边界要短（不调远程、不循环查库、不等待）。
3. 契约先于实现（入参/出参/错误码/幂等先定）。

## 四层
Controller（不写业务）→ Service（事务/编排/权限）→ Domain（规则/状态机）→ Infra（Mapper/Client）。
横切：security · observability。

## 20 条硬规则（速记）
Controller ≤15 行 · 统一 Result · 错误码集中 · 入参 @Valid · 出参不暴露 Entity ·
事务只在应用层 · 事务内无远程调用 · 不 select * · 逻辑删除必带条件 · 乐观锁 ·
写接口幂等 · 分页 ≤100 · 禁 N+1 · LocalDateTime · BigDecimal ·
缓存有 TTL · 线程池显式 · MDC 清理 · 日志脱敏 · 健康检查 + 优雅停机。

## 事务失效六写法
同类调用 · private · catch 吞异常 · 受检异常 · 非 public · 跨线程。

## 越权四型
水平（改 id）· 垂直（调管理接口）· 未授权（漏鉴权）· 参数越权（前端传角色）。
**任何"我是谁、我有什么权限"都不从前端参数来。**

## 数据权限必查四处
列表 · 详情 · 导出 · 计数。少一处就是泄露。

## 缓存三问
key 有命名空间吗？有 TTL 吗？写库后删了吗？
穿透→空值缓存；击穿→互斥重建；雪崩→TTL 抖动。

## 异步三问
在另一个 Bean 吗？事务提交后才发吗？失败了能重试且幂等吗？

## 最坑 12 条
1 事务自调用 ｜ 2 受检异常不回滚 ｜ 3 循环查库 ｜ 4 深分页 ｜ 5 select *
6 唯一索引不含 deleted ｜ 7 double 算钱 ｜ 8 时区差 8 小时 ｜ 9 线程池无界
10 traceId 断在异步 ｜ 11 日志有手机号 ｜ 12 生产开着 swagger

## 评审六问
事务里有 IO 吗？换账号改 id 能看到吗？调用两次会怎样？explain 什么样？
缓存失效会怎样？怎么回滚？

## 门禁
compile · test · ArchUnit · SQL 检查 · 依赖 CVE · 启动烟测 · 契约比对。
**每个门禁都要有反例证明它会红。**

## v2.0 可执行层
`node scripts/scaffold.mjs --dir .. --name x --title "X" [--dry]` 生成可运行 6 模块骨架；
生成工程：`.\mvnw.cmd -B test`、`java -jar *-starter/target/*.jar`（demo profile / H2）、`node scripts/gates/check_all.mjs`。
细节：`RUNBOOK.md`（动作顺序）· `DEPENDENCIES.md`（版本与用途）· `PROMPT.md`（模型无关指令卡）。
