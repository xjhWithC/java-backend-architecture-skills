# 缓存 / 异步 / 可观测性

## 目录
- 1. 缓存 key 规范
- 2. 三类缓存问题与解法
- 3. 缓存与数据库的一致性
- 4. 线程池
- 5. 异步与事务的边界
- 6. 定时任务
- 7. 日志与 traceId
- 8. 指标与健康检查

---

## 1. 缓存 key 规范

```
{系统}:{域}:{实体}:{标识}[:{版本}]
order:order:detail:10086
order:order:list:dept:12:page:1
auth:token:blacklist:1001:1726800000
```

| 规则 | 原因 |
|---|---|
| 带系统前缀 | 多系统共用一个 Redis 实例时不会撞 |
| 层级用 `:` | 便于 `SCAN` 与批量失效 |
| 不把明文手机号/身份证放 key | key 会进监控与慢日志 |
| 统一在 `CacheKeys` 类里生成 | 散落各处必然拼错 |
| 必须设 TTL | 无 TTL 的 key 是内存泄漏 |

**禁止**：`keys *`（阻塞 Redis）、`flushdb`（清别人数据）。

---

## 2. 三类问题

| 问题 | 现象 | 解法 |
|---|---|---|
| 穿透 | 查不存在的数据，每次都打到 DB | 缓存空值（TTL 1–5 min）+ 布隆过滤器（可选） |
| 击穿 | 热点 key 过期瞬间大量并发回源 | 逻辑过期 / 互斥重建（`SETNX` 锁） |
| 雪崩 | 大批 key 同时过期 | TTL 加随机抖动（±20%） |

```java
// 互斥重建
String v = cache.get(key);
if (v == null) {
    if (cache.setIfAbsent(lockKey, "1", Duration.ofSeconds(5))) {
        try { v = load(); cache.set(key, v, ttlWithJitter()); }
        finally { cache.delete(lockKey); }
    } else {
        Thread.sleep(50); return getWithRetry(key);   // 等别人重建
    }
}
```

---

## 3. 缓存与数据库的一致性

| 策略 | 一致性 | 复杂度 | 建议 |
|---|---|---|---|
| 先更新 DB 再删缓存 | 最终一致（有极小窗口） | 低 | ✅ 默认 |
| 先删缓存再更新 DB | 并发下易脏 | 中 | ❌ 不推荐 |
| 延迟双删 | 略好 | 中 | 仅在强需求时 |
| 订阅 binlog 失效 | 最好 | 高 | 大规模系统才上 |

**纪律**：缓存只用于"可容忍短暂旧数据"的读场景；**金额、库存、状态机**不要只靠缓存。

---

## 4. 线程池

```java
@Bean("bizExecutor")
public ThreadPoolTaskExecutor bizExecutor() {
    var e = new ThreadPoolTaskExecutor();
    e.setCorePoolSize(8);
    e.setMaxPoolSize(32);
    e.setQueueCapacity(200);                       // 必须有界
    e.setThreadNamePrefix("biz-");
    e.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
    e.setWaitForTasksToCompleteOnShutdown(true);
    e.setAwaitTerminationSeconds(30);
    return e;
}
```

| 规则 | 原因 |
|---|---|
| 禁止 `Executors.newFixedThreadPool` | 队列无界 → OOM |
| 必须命名线程 | 排障时能看到 `biz-3` 而不是 `pool-2-thread-1` |
| 拒绝策略要明确 | 默认 `AbortPolicy` 会丢任务且无提示 |
| 队列有界 | 无界队列 = 内存炸弹 |
| 优雅停机 | 不然重启时任务被腰斩 |

**虚拟线程（Java 21）**：IO 密集型可以直接用 `Executors.newVirtualThreadPerTaskExecutor()`，
但**不要**用于 CPU 密集任务，也不要在里面做 `synchronized` 长阻塞（会 pin 住载体线程）。

---

## 5. 异步与事务

| 场景 | 正确做法 | 错误做法 |
|---|---|---|
| 事务提交后再发消息 | `TransactionSynchronizationManager.registerSynchronization` 或 `@TransactionalEventListener(AFTER_COMMIT)` | 事务里直接发 MQ |
| 异步任务要读刚写的数据 | 传参而不是让异步线程查库 | 异步里查库（可能读不到未提交数据） |
| `@Async` 方法 | 放在另一个 Bean，public | 同类调用（不生效） |
| MDC/traceId | 异步线程里手动 set | 默认不继承父线程 |

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
public void onCreated(OrderCreated e) { mq.send(e); }   // 提交后才发
```

---

## 6. 定时任务

| 项 | 规则 |
|---|---|
| 多实例 | 必须加分布式锁，或配置只在一台启用（`@ConditionalOnProperty`） |
| 幂等 | 任务本身要可重入（按业务键去重） |
| 超时 | 设上限，避免跑飞 |
| 观测 | 记录开始/结束/耗时/处理条数；失败告警 |
| 补数 | 支持按时间窗重跑（`--from --to`） |

---

## 7. 日志与 traceId

```java
// TraceFilter 最前面
String traceId = request.getHeader("X-Trace-Id");
if (traceId == null) traceId = UUID.randomUUID().toString().replace("-", "");
MDC.put("traceId", traceId);
response.setHeader("X-Trace-Id", traceId);
try { chain.doFilter(req, res); } finally { MDC.clear(); }   // 必须 clear
```

日志格式（JSON 便于采集）：

```json
{"ts":"2026-11-20T09:10:00.123+08:00","level":"INFO","traceId":"a1b2","userId":"1001","logger":"OrderService","msg":"创建订单","orderId":"...","costMs":35}
```

| 规则 | 说明 |
|---|---|
| 异常必须带堆栈 | `log.error("...", e)` 而不是 `log.error(e.getMessage())` |
| 不打印大对象 | 列表/文件内容会撑爆日志 |
| 敏感字段脱敏 | 统一 `MaskUtil` |
| 业务关键节点必打 | 入口、出口、外部调用、状态变更 |
| 异步线程补 MDC | 否则日志里 traceId 是空的 |

---

## 8. 指标与健康检查

| 指标 | 类型 | 用途 |
|---|---|---|
| `http_server_requests_seconds` | Timer | 接口 P95/P99 |
| `biz_order_created_total` | Counter | 业务量 |
| `cache_hit_ratio` | Gauge | 缓存效果 |
| `thread_pool_active` | Gauge | 线程池饱和 |
| `llm_tokens_total` | Counter | 成本 |

```yaml
management:
  endpoints.web.exposure.include: health,info,prometheus
  endpoint.health.show-details: when-authorized
server.shutdown: graceful
spring.lifecycle.timeout-per-shutdown-phase: 30s
```

**健康检查要区分**：`/health/liveness`（进程活着）与 `/health/readiness`（能接流量，DB/Redis 可用）。
K8s 用错会导致"DB 挂了把 Pod 全重启"。
