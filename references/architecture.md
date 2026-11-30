# 架构落地（分层 / 包结构 / 依赖 / 拆分）

## 目录
- 1. 四层落地到包结构
- 2. 依赖规则与 ArchUnit
- 3. 模块（Maven）划分
- 4. 何时拆服务
- 5. 横切关注点放哪
- 6. 与前端/调用方的契约面

---

## 1. 四层落地到包结构

```
com.<org>.<app>
├─ common/                      无框架依赖
│  ├─ result/ Result, PageResult, PageQuery
│  ├─ exception/ BusinessException, ErrorCode
│  └─ util/ JsonUtil, DateUtil, MoneyUtil
├─ framework/                   基础设施装配（只被 service 依赖）
│  ├─ security/  JwtService, AuthFilter, SecurityConfig, LoginUser
│  ├─ web/       GlobalExceptionHandler, WebConfig, TraceFilter
│  ├─ mybatis/   MyBatisConfig, TypeHandlers
│  ├─ cache/     CacheService, CacheKeys
│  └─ async/     ThreadPoolConfig, AsyncConfig
└─ modules/
   ├─ order/
   │  ├─ api/            dto/ vo/ enums/ OrderError
   │  ├─ controller/     OrderController
   │  ├─ service/        OrderService（接口）OrderServiceImpl（实现）
   │  ├─ domain/         Order（实体）OrderStatus（状态机）OrderPolicy（规则）
   │  └─ infra/          OrderMapper, OrderRepositoryImpl, PaymentClient
   ├─ product/
   └─ user/
```

**判据**：`modules/order` 里能不能独立删掉、编译通过？能 → 边界清楚。

### 各层写法约定

| 层 | 类名 | 输入 | 输出 | 事务 |
|---|---|---|---|---|
| Controller | `XxxController` | `XxxQueryDTO` / `XxxSaveDTO` | `Result<XxxVO>` | ❌ |
| Service | `XxxService` + `XxxServiceImpl` | DTO 或领域参数 | VO / 领域对象 | ✅ |
| Domain | `Xxx`（实体）、`XxxPolicy` | 领域参数 | 判定结果 | ❌ |
| Infra | `XxxMapper`、`XxxClient` | 查询条件 | 实体 / 原始数据 | ❌ |

**Service 要不要接口**：一个实现 + 无多态需求 → **不要接口**（YAGNI）。
有多实现（策略/多数据源）→ 才抽接口。`XxxServiceImpl` 这种后缀在有接口时才用。

---

## 2. 依赖规则与 ArchUnit

| 规则 | 违反的后果 |
|---|---|
| Controller 只能调 Service | Controller 里出现 Mapper → SQL 与事务失控 |
| Service 不能相互注入（同域内可以，跨域禁止） | 循环依赖、事务嵌套 |
| Domain 不 import Spring Web / Mapper | 领域规则无法单测 |
| Infra 不 import Service | 反向依赖，模块无法独立 |

```java
// 跨域禁止：order 的 service 不能 import product 的 service
@ArchTest static final ArchRule crossDomain =
    noClasses().that().resideInAPackage("..order.service..")
        .should().dependOnClassesThat().resideInAPackage("..product.service..");

// 禁止 Controller 依赖 Mapper
@ArchTest static final ArchRule controllerNoMapper =
    noClasses().that().resideInAPackage("..controller..")
        .should().dependOnClassesThat().resideInAPackage("..mapper..");
```

---

## 3. 模块（Maven）划分

| 模块 | 依赖 | 内容 | 不该有 |
|---|---|---|---|
| `xxx-common` | 无 | Result、异常、枚举、工具 | Spring 注解 |
| `xxx-framework` | common + spring | Security、Web、MyBatis、Redis | 业务实体 |
| `xxx-<域>-api` | common | DTO/VO/枚举/错误码 | 实体、Mapper |
| `xxx-<域>-service` | 本域 api + framework | 实现 | Controller 以外的 Web 依赖 |
| `xxx-starter` | 全部 service | Application、配置、Flyway | 业务逻辑 |

**版本管理**：父 POM 的 `dependencyManagement` 锁全部第三方版本；
子模块不写 `<version>`（内部模块除外，用 `${project.version}`）。
**仓库**：内网 Nexus 优先，公网仓库只作 fallback（构建可复现）。

---

## 4. 何时拆服务

| 信号 | 结论 |
|---|---|
| "以后可能要大" | ❌ 不拆 |
| 某个域要独立扩容（如导出/报表 CPU 密集） | ✅ 拆这一个 |
| 团队 >15 人且发布互相阻塞 | ✅ 按团队边界拆 |
| 需要不同技术栈 | ✅ 拆 |
| 只是想"架构好看" | ❌ 不拆 |

**拆分前置条件**（缺一不拆）：有链路追踪、有统一配置、有契约测试、有自动化部署。
否则拆完就是"分布式单体 + 排障地狱"。

---

## 5. 横切关注点放哪

| 关注点 | 放哪 | 不要放哪 |
|---|---|---|
| 认证 | `framework.security.AuthFilter` | 各 Controller 里手动解析 token |
| 授权（接口级） | `@PreAuthorize` / 自定义注解 + AOP | Service 里 if-else 判角色 |
| 数据权限（行级） | 查询构造器统一注入条件 | 每个 Mapper 手写 dept 条件 |
| 审计 | AOP + `@AuditLog` | 业务代码里 insert 日志表 |
| 幂等 | 拦截器/注解 + Redis 或唯一索引 | 每个接口自己写 |
| 限流 | 网关或 Filter | Service 里计数 |
| 追踪 | Filter 生成 traceId → MDC | 手动传参 |

**原则**：横切逻辑只写一次；写第二次的时候就要抽。

---

## 6. 契约面（对前端/调用方）

只承诺三件事：

1. **统一返回**：`{code, msg, data}`；HTTP 状态码只表达传输层（200/502/504），业务结果看 `code`。
2. **分页**：请求 `{page, size}`（1 基，`size ≤ 100`），返回 `{records, total, page, size}`。
3. **时间/金额**：时间 `yyyy-MM-dd HH:mm:ss`（`Asia/Shanghai`）；金额字符串（`BigDecimal.toPlainString()`）。

**OpenAPI**：`springdoc` + 分组；DTO 上必须有 `@Schema(description)`，否则前端只能猜。
