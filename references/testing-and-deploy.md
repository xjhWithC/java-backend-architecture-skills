# 测试与部署

## 目录
- 1. 测试金字塔（Java 版）
- 2. 单测纪律
- 3. 切片测试
- 4. 集成测试（Testcontainers）
- 5. 契约测试
- 6. 配置分层与环境
- 7. 打包与 JVM
- 8. 容器与上线
- 9. 回滚

---

## 1. 测试金字塔

| 层 | 占比 | 工具 | 测什么 | 速度 |
|---|---|---|---|---|
| 单元 | 70% | JUnit 5 + AssertJ + Mockito | 领域规则、计算、状态机、工具 | 毫秒 |
| 切片 | 20% | `@WebMvcTest` / `@MybatisTest` | Controller 合同、SQL 映射 | 秒 |
| 集成 | 8% | `@SpringBootTest` + Testcontainers | 全链路（API→DB→Redis） | 十秒 |
| 契约 | 2% | REST Assured / 生成的 client | 与前端/下游的字段一致性 | 秒 |

**判据**：`mvn test` 全量 ≤3 分钟。超过说明集成测试太多，或没有用切片。

---

## 2. 单测纪律

```java
@Test
void 库存不足时下单抛业务异常() {
    var cmd = new CreateOrderCmd(1L, 999);
    assertThatThrownBy(() -> orderService.create(cmd))
        .isInstanceOf(BusinessException.class)
        .hasMessage("库存不足");
}
```

| 规则 | 原因 |
|---|---|
| 测行为不测实现 | 方法重命名不该让测试红 |
| 一个测试一个断言主题 | 失败时能直接定位 |
| 不 mock 被测类 | mock 了等于测 mock |
| 时间/随机数注入 | 否则测试不可复现 |
| 不用 `Thread.sleep` | 用 `Awaitility` |
| 测试名说清场景与预期 | 中文命名在这里是优点 |

**Mockito 的坑**：`when(x).thenReturn()` 对 `final` 类无效（需 `mockito-inline`）；
`@Mock` 与 `@InjectMocks` 混用时，构造器注入的依赖不会自动注入（要用 `@ExtendWith` 或手写构造）。

---

## 3. 切片测试

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockBean OrderService service;          // Boot 3.4+ 用 @MockitoBean

    @Test void 未登录返回401() throws Exception {
        mvc.perform(post("/api/v1/orders")).andExpect(jsonPath("$.code").value(401));
    }
}
```

| 切片 | 只加载 | 用途 |
|---|---|---|
| `@WebMvcTest` | Web 层 + 指定 Controller | 参数校验、鉴权、返回结构 |
| `@MybatisTest`/`@JdbcTest` | 数据层 | SQL 正确性（配合 H2 或容器） |
| `@DataJpaTest` | JPA | 若用 JPA |

**注意**：`@WebMvcTest` 默认不加载 Security 配置，要 `@Import(SecurityConfig.class)`，
否则测出来的 401 是假的。

---

## 4. 集成测试

```java
@SpringBootTest(webEnvironment = RANDOM_PORT)
@Testcontainers
class OrderFlowIT {
    @Container static MySQLContainer<?> mysql = new MySQLContainer<>("mysql:8.0.36");
    @Container static GenericContainer<?> redis = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);
    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", mysql::getJdbcUrl);
        r.add("spring.datasource.username", mysql::getUsername);
        r.add("spring.datasource.password", mysql::getPassword);
        r.add("spring.data.redis.host", redis::getHost);
        r.add("spring.data.redis.port", () -> redis.getMappedPort(6379));
    }
}
```

**为什么不用 H2 替 MySQL**：方言、索引、`on duplicate key`、JSON 函数、时区全都不一样，
用 H2 测过的 SQL 上线照样炸。要么容器化 MySQL，要么不测。

---

## 5. 契约测试

最小可行做法：启动后抓 `/v3/api-docs`，与前端 `types.ts` 做字段比对，不一致就红。
比"人工对一遍"可靠一个量级。

---

## 6. 配置分层与环境

```
application.yml            # 公共：应用名、actuator、jackson 时区
application-local.yml      # 本地：连测试库、debug 日志、dev 开关
application-test.yml       # 测试环境
application-prod.yml       # 生产：只读账号、关闭 sql 日志、连接池调优
```

| 规则 | 说明 |
|---|---|
| 环境配置只覆盖差异 | 公共项写在 `application.yml` |
| 密钥只来自环境变量 | `${DB_PASSWORD}`，不给默认值 |
| 生产禁止 `show-sql` | 日志爆炸 + 泄露 SQL |
| 配置项要有默认值或启动校验 | 缺配置要启动失败（fail fast），不要运行到一半才 NPE |
| 配置变更可追溯 | 配置中心有版本与审批 |

**反例**：把测试库密码写进 `application.yml` 并提交 —— 这是最常见的事故源。

---

## 7. 打包与 JVM

```bash
mvn -q -DskipTests clean package
java -jar app.jar \
  --spring.profiles.active=prod \
  -Xms2g -Xmx2g \
  -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
  -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/data/dump \
  -Duser.timezone=Asia/Shanghai -Dfile.encoding=UTF-8
```

| 项 | 建议 |
|---|---|
| 堆 | 容器内存的 60–70%；`-Xms = -Xmx` 避免动态扩缩 |
| GC | 默认 G1；大堆（>16G）考虑 ZGC |
| 时区 | 显式 `-Duser.timezone`，别依赖宿主机 |
| 编码 | `-Dfile.encoding=UTF-8`（JDK 18+ 默认已是 UTF-8） |
| OOM | 必须开 heap dump，否则无从分析 |
| 优雅停机 | `server.shutdown=graceful` + 30s 超时 |

---

## 8. 容器与上线

```dockerfile
FROM eclipse-temurin:17-jre
WORKDIR /app
COPY target/app.jar app.jar
ENV TZ=Asia/Shanghai JAVA_OPTS="-Xms1g -Xmx1g"
EXPOSE 8088
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8088/actuator/health/liveness || exit 1
ENTRYPOINT ["sh","-c","java $JAVA_OPTS -jar app.jar"]
```

| 检查项 | 判据 |
|---|---|
| 镜像不带构建工具 | 用 `jre` 不是 `jdk` |
| 不以 root 运行 | `USER app` |
| 健康检查用 liveness | 不是 readiness（否则 DB 抖动会连环重启） |
| 启动时间 | < 30s；超了查 Flyway 与连接池初始化 |
| 日志到 stdout | 由平台采集，不写文件 |

---

## 9. 回滚

| 层 | 回滚方式 | 前提 |
|---|---|---|
| 应用 | 切回上一个镜像 tag | 镜像不可变 |
| 配置 | 配置中心版本回退 | 配置有版本 |
| 数据库 | 只允许**向前兼容**的变更 | 见下 |
| 数据 | 备份 + 脚本 | 有备份策略 |

**数据库变更三原则**（保证可回滚）：
1. **加字段**：先加可空列 → 双写 → 回填 → 加约束（四步，不一步到位）；
2. **改字段**：加新列，双写，读新列，删旧列（跨版本）；
3. **删字段**：先停止读写，观察一个版本，再删。

**禁止**：在发布脚本里 `drop column` / `rename column`（回滚必炸）。
