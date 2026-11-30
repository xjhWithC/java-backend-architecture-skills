# DEPENDENCIES — 依赖、版本与升级策略

> 原则：**父 POM 是版本唯一真源**；子模块不写版本号；升级只改父 POM 的 `<properties>`，然后跑门禁 + 测试。
> 版本以生成工程里 `pom.xml` 为准（本文档记录选型理由与移除影响）。

---

## 1. 工具链

| 工具 | 版本 | 谁需要 | 说明 |
|---|---|---|---|
| JDK | **17**（21 亦可） | 构建 + 运行 | 骨架 `maven.compiler.release=17`；Spring Boot 3.5 最低 17 |
| Maven Wrapper | **3.9.9** | 构建 | `.mvn/wrapper/maven-wrapper.properties` 指向 3.9.9；首次运行自动下载，无需本机装 Maven（wrapper 脚本版本 3.3.4，`only-script` 类型） |
| Node.js | **≥ 20** | 仅脚手架/门禁脚本 | 生成工程、跑 `scripts/gates/*.mjs` 不依赖 npm 包；构建运行不需要 Node |
| Docker（可选） | 任意近期版本 | local profile | `docker-compose.yml` 起 MySQL 8 / Redis 7（Redis 默认 profile 不启动） |
| git（建议） | 任意近期版本 | 协作/回滚 | 缺失不阻塞构建 |

---

## 2. 直接依赖（生成工程立即可用）

| 坐标 | 版本 | scope | 用途 | 为什么选它 | 移除影响 |
|---|---|---|---|---|---|
| `org.springframework.boot:spring-boot-dependencies`（BOM） | **3.5.8** | import | 统一管理 Spring/Jackson/H2/Flyway/JUnit/MySQL 驱动等版本 | 官方 BOM，版本互相验证过；避免手写一堆版本号 | 所有 BOM 管理的依赖要逐个写版本，极易版本错配 |
| `org.springframework.boot:spring-boot-starter-web` | 3.5.8（BOM） | compile | MVC + Tomcat + Jackson | 骨架的接入层基础 | Controller/HTTP 全部不可用 |
| `org.springframework.boot:spring-boot-starter-validation` | 3.5.8（BOM） | compile | `@Valid` / 参数校验（失败码 2002） | 契约要求入参必须校验（R4） | `@Valid` 不生效，校验错误不会被拦截 |
| `org.springframework.boot:spring-boot-starter-security` | 3.5.8（BOM） | compile | 认证授权、`@PreAuthorize`、BCrypt | 生态标准，方法级权限开箱可用 | 安全链路消失，所有接口裸奔 |
| `org.springframework.boot:spring-boot-starter-oauth2-resource-server` | 3.5.8（BOM） | compile | JWT 解析/校验（内含 Nimbus `spring-security-oauth2-jose`） | 官方推荐；**不引 jjwt**，减少一个自维护的密码学依赖 | Bearer token 无法验签，登录后接口全 401 |
| `org.springframework.boot:spring-boot-starter-actuator` | 3.5.8（BOM） | compile | `/actuator/health`、`info`（R20） | 部署探针标准 | 健康检查/优雅停机观测缺失 |
| `org.springframework.boot:spring-boot-starter-jdbc` | 3.5.8（BOM） | compile | 数据源 + HikariCP 连接池 + `JdbcTemplate` | **必须显式引**：MyBatis-Flex starter 把 HikariCP 标成 optional，不引它就没有 `DataSource`，启动会报 `Property 'sqlSessionFactory' or 'sqlSessionTemplate' are required` | 应用无法创建数据源，Mapper/事务/健康检查全部失败 |
| `org.springframework.boot:spring-boot-configuration-processor` | 3.5.8（BOM） | compile（optional） | 生成 `@ConfigurationProperties` 元数据，IDE 提示 | 提升配置体验；不参与运行 | 无运行时影响，仅 IDE 无补全 |
| `com.mybatis-flex:mybatis-flex-spring-boot3-starter` | **1.11.6** | compile | ORM（`@Table`/`BaseMapper`/注解 SQL） | 团队既有栈、轻量、与 Spring Boot 3 兼容（已在真实工程验证） | demo-service 的数据访问整体不可用；换 MyBatis/JPA 需重写 Mapper |
| `com.mysql:mysql-connector-j` | 9.5.0（BOM） | runtime | MySQL 驱动（local/prod） | MySQL 8 官方驱动 | local profile 无法连 MySQL |
| `org.flywaydb:flyway-core` | 11.7.2（BOM） | compile | 数据库版本迁移（local/prod） | 与 Spring Boot 集成成熟；迁移可审计 | 需要手工执行 DDL，DDL 漂移不可控 |
| `org.flywaydb:flyway-mysql` | 11.7.2（BOM） | compile | Flyway 的 MySQL 方言模块 | Flyway 10+ 拆包后的必需模块 | Flyway 启动报 "Unsupported Database: MySQL" |
| `com.h2database:h2` | 2.3.232（BOM） | runtime | demo profile / 测试内存库 | 零外部依赖即可启动；支持 `MODE=MySQL` | demo profile 无法启动，集成测试需要外部库 |
| `org.springframework.boot:spring-boot-starter-test` | 3.5.8（BOM） | test | JUnit 5 / AssertJ / Mockito / TestRestTemplate | 官方测试基座 | 集成测试无法运行 |
| `org.springframework.security:spring-security-test` | 6.5.7（BOM） | test | 安全测试工具（`@WithMockUser` 等） | 写鉴权单测时必需；保留不碍事 | 安全相关单测需要自造 SecurityContext |
| `com.tngtech.archunit:archunit-junit5` | **1.5.1** | test | 架构门禁（分层方向、反向依赖） | 规则可写成可执行测试（G3），失败即构建失败 | 「分层」只能靠代码评审；反向依赖会悄悄扩散 |
| `org.apache.maven.plugins:maven-compiler-plugin` | **3.13.0** | build | 编译（`release=17`、`parameters=true`） | 版本稳定、支持 release 参数 | `@PathVariable` 等参数名缺失（Spring 6 必须 `-parameters`） |
| `org.apache.maven.plugins:maven-surefire-plugin` | **3.5.4** | build | 跑 JUnit 5 测试 | **必须 3.x**：2.x 不识别 JUnit 5，测试会"0 个"却 BUILD SUCCESS | 测试静默不执行，门禁 G2 形同虚设 |
| `org.springframework.boot:spring-boot-maven-plugin` | 3.5.8 | build | 打可执行 fat jar（`java -jar`） | 官方打包 | `java -jar` 不可用，只能 `spring-boot:run` |

### 明确**不引入**的依赖

| 依赖 | 结论 | 替代 |
|---|---|---|
| `io.jsonwebtoken:jjwt` | 不用 | Spring Security 自带 Nimbus `JwtEncoder/JwtDecoder`（HS256） |
| Lombok | 不用 | 手写 getter/setter/构造器；记录类 `record` 减少样板 |
| MapStruct | 不用 | 骨架转换量小，手写 `toVO`；规模化后再评估 |
| Hutool | 不用 | JDK 标准库 + Spring 工具类够用，避免大而全依赖 |
| `spring-boot-starter-data-redis` | 默认不用 | `CacheService` 进程内实现；需要时按第 4 节接入 |
| Springdoc / OpenAPI | 默认不用 | 先保证契约文档 `references/api-contract.md`；需要时按第 4 节接入 |

---

## 3. 传递依赖里值得知道的事实

| 组件 | 版本（BOM 管理） | 说明 |
|---|---|---|
| Spring Framework | 6.2.x | 由 Boot 3.5.8 BOM 决定 |
| Spring Security | 6.5.7 | JWT 解码、方法级权限 |
| Jackson | 2.19.4 | `LocalDateTime` 由 jsr310 模块序列化为 ISO-8601 |
| Tomcat | 10.1.49 | 内嵌容器 |
| JUnit Jupiter | 5.12.2 | 测试引擎 |
| H2 | 2.3.232 | demo/测试 |
| Flyway | 11.7.2 | local/生产迁移 |

> 查实际解析结果：`.\mvnw.cmd -B dependency:tree`（Windows）/ `./mvnw -B dependency:tree`。

---

## 4. 可选依赖（按需接入，不阻塞骨架）

### 4.1 Redis（缓存/分布式锁/幂等）

```xml
<!-- 父 POM dependencyManagement：Spring Boot BOM 已管理版本，子模块加依赖不写版本 -->
<!-- starter 或 framework 模块 -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-redis</artifactId>
</dependency>
```

1. 在 `application-local.yml` 配 `spring.data.redis.*`（默认 `127.0.0.1:6379`）；
2. 把 `CacheService` 改成委托 `StringRedisTemplate`（JSON 序列化），签名不变；
3. 幂等键：`SETNX idem:{userId}:{requestId}` TTL 10min；
4. 健康检查：`management.health.redis.enabled=true`（local 已预置为 false，避免没 Redis 时误报 DOWN）；
5. `docker compose --profile redis up -d` 可起 Redis 7。

**移除影响**：无编译耦合（所有调用都在 `CacheService` 门面后）。

### 4.2 springdoc-openapi（Swagger）

```xml
<dependency>
  <groupId>org.springdoc</groupId>
  <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>
  <version>2.8.9</version> <!-- 以官方兼容矩阵为准，Boot 3.5.x 对应 2.8.x -->
</dependency>
```

接入后 `/v3/api-docs` 与 `/swagger-ui.html` 才存在；**生产必须关闭公网访问**（内网/IP 白名单），
对应门禁 G7（与前端 `types.ts` 对齐）见 `references/api-contract.md §9`。

### 4.3 Testcontainers（真实 MySQL 集成测试）

```xml
<dependency>
  <groupId>org.testcontainers</groupId>
  <artifactId>mysql</artifactId>
  <version>1.21.3</version>
  <scope>test</scope>
</dependency>
<dependency>
  <groupId>org.testcontainers</groupId>
  <artifactId>junit-jupiter</artifactId>
  <version>1.21.3</version>
  <scope>test</scope>
</dependency>
```

适合验证「Flyway + MySQL 专有语法」；代价是本地/CI 需要 Docker。骨架默认用 H2 demo 保底。

### 4.4 Hutool（如果团队已有统一工具层）

```xml
<dependency>
  <groupId>cn.hutool</groupId>
  <artifactId>hutool-all</artifactId>
  <version>5.8.43</version>
</dependency>
```

**不建议**新项目引入：日期/JSON/加密都能用 JDK + Jackson + Spring 解决；引入前确认不在核心链路制造隐式约定。

### 4.5 Lombok（如果团队强制统一风格）

```xml
<dependency>
  <groupId>org.projectlombok</groupId>
  <artifactId>lombok</artifactId>
  <scope>provided</scope>
</dependency>
```

需要同时在父 POM 的 `maven-compiler-plugin` 配 `annotationProcessorPaths`。骨架默认不用，
避免"IDE 没开注解处理就编译失败"这类环境问题。

---

## 5. 升级策略

1. **一次只升一层**：Spring Boot patch（3.5.x）→ MyBatis-Flex → ArchUnit → 插件版本；
2. 只改父 POM：
   - `<spring-boot.version>`；
   - `<mybatis-flex.version>`；
   - `<archunit.version>`；
   - 插件版本属性；
3. 升级后按顺序自证（缺一不可）：
   ```bash
   .\mvnw.cmd -B -DskipTests package     # 编译/打包
   .\mvnw.cmd -B test                    # 单测 + ArchUnit
   node scripts/gates/check_all.mjs
   node scripts/gates/selftest.mjs
   # 启动后 curl /actuator/health + 登录 + 分页
   ```
4. 高危 CVE 检查（G5，需要网络）：
   ```bash
   .\mvnw.cmd -B org.owasp:dependency-check-maven:check   # 首次会下载 NVD 数据，较慢
   ```
   或将 `dependency:tree` 输出接入公司 SCA 平台；**高危未处理不得发布**。
5. 兼容性验证点：Spring Security 6.5 → 7 是破坏性升级，JWT 与过滤器链要重点回归；
   MyBatis-Flex 1.x 小版本升级看 Release Notes 的 mapper API 变更。
6. 升级提交必须带：版本差异说明 + 门禁/测试输出 + 回滚点（上一个可构建 commit）。

---

## 6. 已知环境风险

| 风险 | 影响 | 处置 |
|---|---|---|
| 首次 `mvnw` 下载 Maven / 依赖慢或失败 | 构建卡住 | 改 wrapper `distributionUrl` 为镜像；或 `MVNW_REPOURL`；或拷 `~/.m2` |
| 依赖 Maven 中央仓库受网络限制 | 依赖解析失败 | 父 POM 已配 aliyun 仓库；海外可删；企业内网配 `settings.xml` mirror/proxy |
| H2 与 MySQL 语法差异 | demo 通过、local 失败（或反之） | 生产 DDL/查询以 local（Flyway+MySQL）为准；H2 只做冒烟 |
| JDK 21 与 JDK 17 行为差异 | 个别库反射/字节码问题 | 交付统一 JDK 17；CI 用 17 复现 |
| 版本号手写在子模块 | 升级漏改、版本漂移 | 门禁人工项：子模块 `<dependency>` 不写 `<version>`（版本全部来自父 POM） |
