# __TITLE__

Spring Boot 3.5 多模块后端骨架，由 `java-backend-architecture` 技能生成，**开箱即可构建、启动、测试**。

| 项 | 值 |
|---|---|
| Java | 17（21 亦可，见 `.mvn`/pom） |
| Spring Boot | 3.5.8 |
| 持久层 | MyBatis-Flex 1.11.6 |
| 数据库 | demo profile：H2 内存（默认，零依赖）· local profile：MySQL 8 + Flyway |
| 鉴权 | 无状态 JWT（Spring Security Nimbus，HS256），方法级 `@PreAuthorize` |
| 端口 | 8088 |

## 5 分钟启动（Windows PowerShell / macOS / Linux）

```powershell
# 1. 构建（首次会自动下载 Maven 3.9.9，见 .mvn/wrapper/maven-wrapper.properties）
.\mvnw.cmd -B -DskipTests package
# macOS/Linux: ./mvnw -B -DskipTests package

# 2. 启动（默认 profile=demo：H2 内存库 + 种子数据，不依赖 MySQL/Redis）
java -jar __NAME__-starter/target/__NAME__-starter-__VERSION__.jar

# 3. 另开一个终端：健康检查 → 登录 → 带 token 访问
curl.exe http://127.0.0.1:8088/actuator/health
curl.exe -X POST http://127.0.0.1:8088/api/v1/auth/login -H "Content-Type: application/json" -d '{\"username\":\"admin\",\"password\":\"admin123\"}'
curl.exe "http://127.0.0.1:8088/api/v1/demos?page=1&size=10" -H "Authorization: Bearer <上一步的 accessToken>"
```

macOS/Linux 把 `curl.exe` 换成 `curl`。演示账号：`admin / admin123`（仅 demo，生产必须替换为查库 + 删掉演示账号）。

统一返回体固定为 `{ "code": 200, "msg": "ok", "data": ... }`；分页数据为 `{ "records": [], "total": 3, "page": 1, "size": 10 }`。
401/403 也返回 HTTP 200 + `code=401/403`（契约见技能 `references/api-contract.md`）。

## 结构

```
__NAME__/
├─ pom.xml                     父 POM：BOM + 版本属性 + 插件管理 + 镜像仓库
├─ mvnw / mvnw.cmd / .mvn/     Maven Wrapper 3.9.9（无需本机装 Maven）
├─ .gitignore / .editorconfig / docker-compose.yml / .env.example
├─ __NAME__-common/            纯 JDK 契约层：BaseResult / PageResult / PageQuery / ErrorCode / BusinessException
├─ __NAME__-framework/         横切层：web(TraceFilter/GlobalExceptionHandler/CorsConfig) · security(JWT/登录/当前用户) · cache · async
├─ __NAME__-demo-api/          demo 域契约：DTO / VO / DemoError（只依赖 common）
├─ __NAME__-demo-service/      demo 域实现：controller → service → domain/mapper
├─ __NAME__-starter/           装配与打包：Application + application*.yml + Flyway/种子 SQL + 集成测试
└─ scripts/gates/             结构 / SQL 门禁 + 自证（Node 标准库，无需 npm install）
```

依赖方向（反向依赖一次，这个模块就再也测不了）：

```
starter → demo-service → demo-api
                    ↘ framework → common
```

## 接口

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/v1/auth/login` | 匿名 | 登录，返回 HS256 access token（claims 含 username/authorities） |
| GET | `/api/v1/auth/me` | 已登录 | 当前用户（从 `UserContext` 取，不解析 token） |
| GET | `/api/v1/demos?page=1&size=10&keyword=` | `demo:view` | 分页列表（PageResult） |
| GET | `/api/v1/demos/{id}` | `demo:view` | 按 id 查（带短时缓存） |
| POST | `/api/v1/demos` | `demo:create` | 创建（`@Valid` 校验错误码 2002） |
| DELETE | `/api/v1/demos/{id}` | `demo:delete` | 逻辑删除（`deleted` 写本行 id 墓碑） |

## 配置

| profile | 数据源 | Flyway | 适用 |
|---|---|---|---|
| `demo`（默认） | H2 内存 + `spring.sql.init` 建表/种子 | 关闭 | 本地开发、演示、集成测试 |
| `local` | MySQL（环境变量，见 `.env.example`） | 开启（`db/migration/V1__demo.sql`） | 联调、预发 |

```powershell
# local：先起 MySQL（docker compose up -d），再设环境变量启动
$env:SPRING_PROFILES_ACTIVE = "local"
$env:DB_HOST = "127.0.0.1"; $env:DB_USER = "root"; $env:DB_PASSWORD = "root"; $env:DB_NAME = "__NAME__"
java -jar __NAME__-starter/target/__NAME__-starter-__VERSION__.jar
```

Redis 默认**不引依赖**（`CacheService` 用进程内 Map 兜底）；接入方式见技能 `DEPENDENCIES.md`。

## 门禁（能机器判的别靠人）

```powershell
node scripts/gates/check_all.mjs      # 结构 + SQL 门禁（秒级）
node scripts/gates/selftest.mjs       # 门禁自证：每条门禁都能被"写坏"弄红
.\mvnw.cmd -B -DskipTests package     # G1 编译
.\mvnw.cmd -B test                    # G2 单测 + G3 架构（ArchUnit）
```

## 规则对齐

本骨架按技能 `SKILL.md` 的规则落地，改代码前先看对应分册：

| 骨架里的东西 | 规则 | 分册 |
|---|---|---|
| 模块/包/依赖方向，`ArchitectureTest` | R1–R7 · 四层 + 两横切 | `references/architecture.md` |
| `BaseResult` / `DemoError` / 2002 校验错 / 分页上限 100 | R2/R3/R4/R12 | `references/api-contract.md` |
| 逻辑删除墓碑、事务在 Service、`@Select` 显式列 | R6–R9 | `references/data-and-transaction.md` |
| JWT claims、`@PreAuthorize`、`UserContext` | 权限双闸 | `references/auth-and-security.md` |
| traceId + MDC + 线程池透传、缓存 key、命名线程池 | R16–R18 | `references/cache-async-observability.md` |
| demo/local 双 profile、优雅停机、actuator health | R20 | `references/testing-and-deploy.md` |

## 常见问题

- **第一次 `mvnw` 卡住**：要下载 Maven 3.9.9（约 9MB）。网络受限时改 `.mvn/wrapper/maven-wrapper.properties` 的 `distributionUrl` 为镜像地址。
- **8088 被占用**：改 `application.yml` 的 `server.port` 或启动加 `--server.port=8090`。
- **H2 与 MySQL 语法差异**：demo 的数据初始化走 `db/demo/schema.sql`（H2 MySQL 模式），生产 DDL 走 `db/migration/`（Flyway，MySQL）。不要混用。
- **登录 401**：检查 `security.secret` 是否 ≥32 字节；检查请求头是 `Authorization: Bearer <token>`。
