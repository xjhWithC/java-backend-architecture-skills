# 接口契约（返回体 / 错误码 / 分页 / 幂等 / 流式）

> 契约一旦发布，改动成本是"所有调用方一起改"。所以**先定契约，再写实现**。

## 目录
- 1. 统一返回体
- 2. 错误码设计
- 3. 分页与排序
- 4. 幂等
- 5. 参数校验
- 6. 版本与兼容
- 7. 流式（SSE）接口
- 8. 文件上传下载
- 9. OpenAPI 纪律

---

## 1. 统一返回体

```java
public record Result<T>(int code, String msg, T data) {
    public static <T> Result<T> ok(T data) { return new Result<>(200, "ok", data); }
    public static <T> Result<T> ok() { return new Result<>(200, "ok", null); }
    public static <T> Result<T> fail(ErrorCode e) { return new Result<>(e.code(), e.message(), null); }
    public static <T> Result<T> fail(int code, String msg) { return new Result<>(code, msg, null); }
}
```

**三条纪律**：
1. `code` 是**业务结果**，HTTP 状态只表达传输层。401 也用 HTTP 200 + `code=401`（前端只判 code）。
2. `msg` 是**给人看的**，可以变；`code` 是**给程序判的**，不可变。
3. `data` 为 `null` 时不要省略字段（固定 schema，前端不用做 `?.` 防御）。

**反例**：一半接口返回 `Result`，一半直接返回对象 —— 前端要写两套解包。

---

## 2. 错误码设计

| 段 | 用途 | 示例 |
|---|---|---|
| 200 | 成功 | — |
| 400–499 | 通用客户端错 | 401 未登录 / 403 无权限 / 429 限流 |
| 500 | 未预期服务端错 | — |
| 1000–1999 | 认证授权 | 1001 令牌失效 / 1002 账号锁定 |
| 2000–2999 | 参数与校验 | 2001 必填缺失 |
| 5000–5999 | 业务域错误 | 5001 库存不足 |

```java
public enum OrderError {
    STOCK_NOT_ENOUGH(5101, "库存不足"),
    ORDER_LOCKED(5102, "订单已锁定，不能修改");
    private final int code; private final String message;
}
```

**规则**：
- 同一个语义只能有一个码（"库存不足"不许在两个地方各定义一次）；
- 码一旦上线**不复用、不改语义**，废弃就把枚举标 `@Deprecated` 并保留；
- 对外暴露的 `msg` 不能含 SQL、堆栈、内部字段名。

---

## 3. 分页与排序

```java
public record PageQuery(int page, int size, String sortBy, String sortOrder) {
    public PageQuery {
        if (page < 1) page = 1;
        if (size < 1) size = 20;
        if (size > 100) size = 100;          // 上限，防拖库
        if (sortOrder == null) sortOrder = "desc";
    }
}
```

| 规则 | 原因 |
|---|---|
| `size` 上限 100 | 不设上限 = 一次导出全表 |
| `sortBy` 必须**白名单**校验 | 直接拼进 `order by` = SQL 注入 |
| 深分页（page > 1000）改游标 | `limit 100000, 20` 会扫 10 万行 |
| `count` 与 `list` 条件必须一致 | 不一致会出现"共 100 条，翻到第 6 页空了" |
| 总数可选 | 大表可用"是否有下一页"替代 count |

**MyBatis-Flex 分页**：`mapper.paginate(page, size, wrapper)`；`count` 查询在超大表上单独优化
（去掉 order by、只查主键）。

---

## 4. 幂等

写接口必须回答："用户双击会怎样？"

| 方案 | 适用 | 实现 |
|---|---|---|
| 唯一索引 | 天然幂等（同一业务键只能一条） | `UNIQUE KEY uk_biz_no(biz_no)` |
| 幂等键 | 客户端生成 `requestId` | Redis `SETNX idem:{userId}:{requestId}` TTL 10min |
| 状态机 | 状态只能单向流转 | `update ... where status='PENDING'`，影响行数=0 即重复 |
| 令牌 | 表单一次性 token | 提交前取 token，提交时消费 |

```java
// 幂等注解 + Redis
// key 必须带用户维度：只按业务号做 key，两个用户同号会互相顶掉，还会串数据。
@Idempotent(key = "#req.userId + ':' + #req.requestId", ttl = 600)
public void createOrder(CreateOrderCmd req) { ... }
```

**判据**：同一 `(userId, requestId)` 连续发两次，数据库只多一条，第二次返回与第一次**完全一致的结果**（不是报错，也不是空响应）。

**实现要点**（三条缺一条，上面的判据就落不了地）：

1. value 存 `PROCESSING` / `DONE + 首次响应`，第二次命中 `DONE` 时直接回放响应；
2. 首次业务**失败必须删除 key**，否则 10 分钟内的正常重试全被拒；
3. 数据库唯一索引兜底 —— Redis 挂掉时仍然幂等。

---

## 5. 参数校验

```java
public record CreateOrderDTO(
    @NotNull @Positive Long customerId,
    @NotEmpty @Size(max = 50) List<@Valid OrderItemDTO> items,
    @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$") String deliveryDate
) {}
```

| 规则 | 说明 |
|---|---|
| 分组校验 | 新增 `@Validated(Create.class)`，更新 `Update.class` |
| 业务校验不放在注解里 | 校验注解只做"格式"；业务规则（库存、状态）在 Service |
| 校验失败统一异常 | `MethodArgumentNotValidException` → 2002 + 字段级信息 |
| 嵌套对象要 `@Valid` | 忘了它，子对象校验全部失效 |

**错误信息格式**：`{field, message}` 数组，前端能定位到具体字段。

---

## 6. 版本与兼容

| 变更 | 兼容性 | 做法 |
|---|---|---|
| 加可选字段 | ✅ 兼容 | 直接加 |
| 加必填字段 | ❌ 破坏 | 新接口或默认值 |
| 改字段语义 | ❌ 破坏 | 双写期 + 新字段名 |
| 删字段 | ❌ 破坏 | 先标 `@Deprecated`，观察调用量归零再删 |
| 改错误码 | ❌ 破坏 | 不许改，只能新增 |

**URL 版本**：`/api/v1/...`。只在**破坏性变更**时升版本，不要每个小改动都 `/v2`。

---

## 7. 流式（SSE）接口

```java
@PostMapping(value = "/chat/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public SseEmitter stream(@RequestBody ChatRequest req) {
    SseEmitter emitter = new SseEmitter(0L);          // 0 = 不超时（外部 Nginx 要关缓冲）
    executor.execute(() -> {
        try {
            emitter.send(SseEmitter.event().name("meta").data(Map.of("traceId", traceId)));
            for (String delta : llm.stream(req)) {
                emitter.send(SseEmitter.event().name("delta").data(Map.of("text", delta)));
            }
            emitter.send(SseEmitter.event().name("done").data(Map.of("finish", "stop")));
            emitter.complete();
        } catch (Exception e) {
            emitter.completeWithError(e);
        }
    });
    return emitter;
}
```

| 坑 | 说明 |
|---|---|
| Nginx 缓冲 | 必须 `proxy_buffering off` + `X-Accel-Buffering: no`，否则"一次吐出全部" |
| 超时 | `SseEmitter(0L)` 不超时，但要配 Tomcat `connectionTimeout` 与前端重连 |
| 线程占用 | 流式请求占住一个线程，要用独立线程池或虚拟线程 |
| 断连 | `onCompletion`/`onTimeout` 里取消上游 LLM 请求，否则白烧 token |
| 错误语义 | 流开始后无法改 HTTP 状态，错误要用 `event: error` 下发 |

---

## 8. 文件上传下载

| 项 | 规则 |
|---|---|
| 大小 | `spring.servlet.multipart.max-file-size` 与服务端校验双保险 |
| 类型 | 校验 magic number，不只看扩展名 |
| 存储 | 存 OSS/本地，**不存数据库**；库里只存 key |
| 下载 | 鉴权后再签发临时 URL（不要把 bucket 公开） |
| 文件名 | 不信任用户文件名，落盘用 UUID + 白名单扩展名 |
| 病毒 | 至少做扩展名白名单 + 大小限制；敏感场景接扫描 |

---

## 9. OpenAPI 纪律

- 每个 DTO 字段有 `@Schema(description=..., example=...)`；
- 每个接口有 `@Operation(summary=...)`，按业务域分组（`GroupedOpenApi`）；
- 生产环境**关闭** `/v3/api-docs` 公网访问（内网或 IP 白名单）；
- 前端 `types.ts` 与 OpenAPI 的差异应能在 CI 里被发现（最简单的做法：生成一次比对）。
