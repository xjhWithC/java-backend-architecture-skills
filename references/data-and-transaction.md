# 数据访问与事务

## 目录
- 1. 事务边界（五条铁律）
- 2. 事务失效的六种写法
- 3. 查询纪律（N+1 / select * / 深分页）
- 4. 逻辑删除与唯一索引
- 5. 乐观锁与并发
- 6. 批量写入
- 7. 索引与慢查询
- 8. 类型映射（时间/金额/枚举/JSON）

---

## 1. 事务边界：五条铁律

1. **只在应用层开事务**：Controller 不开、Mapper 不开、Domain 不开。
2. **事务要短**：方法体内不做远程调用、不发 MQ、不 sleep、不做大循环。
3. **只包必要的写**：查询不进事务（除非要一致性读）。
4. **一个事务只改一个聚合**：跨聚合用"最终一致 + 补偿"。
5. **事务方法必须 public、必须走代理**。

```java
@Service
public class OrderServiceImpl implements OrderService {

    @Transactional(rollbackFor = Exception.class)
    public void create(CreateOrderCmd cmd) {
        Order order = Order.create(cmd);        // 领域校验（无 IO）
        orderMapper.insert(order);              // 写库
        stockService.deduct(order);             // 同库同事务（跨服务则不行）
        // 事务内只"发布事件"，不在这里做任何外部副作用。
        eventPublisher.publishEvent(new OrderCreated(order));
    }
}

// 关键：只有 @TransactionalEventListener(AFTER_COMMIT) 才叫"事务后投递"。
// 普通 @EventListener 是同步跑在同一个事务/线程里 —— 事务回滚时下游已经消费了。
@Component
class OrderCreatedListener {

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void onCreated(OrderCreated event) {
        // 这里才调用 MQ / 外部 HTTP / 发通知
    }
}
```

> **要"落库 + 发消息"原子**：在同一事务里写一张 outbox 表，提交后由轮询或 CDC 投递。
> 不要指望 `publish` 本身有事务语义 —— 它没有。

---

## 2. 事务失效的六种写法（全都真实发生过）

| 写法 | 为什么失效 | 改法 |
|---|---|---|
| 同类内部调用 `this.methodB()` | 没走代理 | 拆到另一个 Bean，或注入自身代理 |
| `private` / `final` / `static` 方法 | 代理无法覆盖 | 改 public |
| `@Transactional` 打在接口上但用 CGLIB | 版本/配置差异 | 打在实现类方法上 |
| 异常被 catch 后没抛出 | 事务管理器看不到 | 重抛或 `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()` |
| 抛受检异常 | 默认只回滚 RuntimeException | `rollbackFor = Exception.class` |
| 多数据源/多线程 | 事务绑定线程与数据源 | 明确数据源 + 别跨线程 |

**判据**：写一个会抛异常的测试用例，验证数据真的回滚了。没测过就等于没配。

---

## 3. 查询纪律

| 反模式 | 症状 | 改法 |
|---|---|---|
| **N+1** | 列表 20 行发了 21 条 SQL | 批量 `in` 查询后在内存组装；或 join |
| `select *` | 大字段（text/blob）拖慢 | 只查需要的列 |
| 循环里查库 | 1000 行 = 1000 次往返 | 一次 `in` 查回来 |
| 深分页 | `limit 100000,20` 扫 10 万行 | 游标（`where id > lastId`） |
| 无索引查询 | 慢查询日志爆 | 看 `explain`，补索引 |
| 在事务里查大表 | 锁 + 长事务 | 先查后开事务 |

**MyBatis 的 `#{}` 与 `${}`**：`#{}` 是预编译参数，`${}` 是字符串拼接。
`order by ${sortBy}` 必须做白名单，否则就是注入。

---

## 4. 逻辑删除与唯一索引

```sql
-- 逻辑删除：deleted = 0 有效，删除时写本行 id（墓碑）
ALTER TABLE t_order ADD COLUMN deleted BIGINT NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX uk_order_no ON t_order(order_no, deleted);
```

| 坑 | 说明 |
|---|---|
| `deleted` 用 boolean | 同一业务键删除后无法再插入（唯一索引冲突） |
| 查询漏 `deleted = 0` | 删掉的数据又出现了 |
| 唯一索引不含 `deleted` | 删除后重建同编码会失败 |
| 级联删除 | 不要物理删子表；用同一事务标记 |

**MyBatis-Flex**：用 `@Column(isLogicDelete = true)`，或在 Wrapper 里显式加条件。
**不要依赖**框架的全局逻辑删除配置去做权限过滤 —— 那是两件事。

---

## 5. 乐观锁与并发

```sql
UPDATE t_stock SET qty = qty - #{n}, version = version + 1
WHERE sku_id = #{skuId} AND qty >= #{n} AND version = #{version};
```

| 场景 | 方案 |
|---|---|
| 单行高频扣减 | `where qty >= n` 条件更新（不必 version） |
| 多字段并发编辑 | 乐观锁 version，失败重试 ≤3 次 |
| 跨行/跨表一致 | 悲观锁 `select ... for update`（事务要短） |
| 多实例定时任务 | Redis 分布式锁 / 数据库锁表 |

**判据**：并发 50 个请求扣同一库存，最终数量正确且不为负。

---

## 6. 批量写入

| 数据量 | 做法 |
|---|---|
| < 100 | 一条 `insert ... values (...),(...)` |
| 100–1000 | MyBatis `foreach` 批量，每批 500 |
| > 1000 | 分批 + 事务外循环（每批一个事务），或 `LOAD DATA` |
| 更新 | `insert ... on duplicate key update` 或 `case when` 批量 |

**注意**：`rewriteBatchedStatements=true` 要开，否则 JDBC 的 `addBatch` 在 MySQL 上仍是一条条发。

---

## 7. 索引与慢查询

| 规则 | 说明 |
|---|---|
| 区分度低的列不放最左 | 如 `status`、`deleted` |
| 联合索引顺序 | 等值列在前，范围列在后 |
| 函数/隐式转换会让索引失效 | `where date(create_time)=...`、`varchar` 列传数字 |
| `like '%x%'` 不走索引 | 前缀匹配 `like 'x%'` 才走 |
| 索引不是越多越好 | 每个索引都拖慢写入 |
| 慢查询阈值 | `long_query_time=1s`，每周看一次 top 10 |

**上线前必查**：`explain` 里 `type` 不是 `ALL`、`rows` 不超过万级、`Extra` 里没有 `Using filesort`（大表）。

---

## 8. 类型映射

| 类型 | 规则 | 反例 |
|---|---|---|
| 时间 | `LocalDateTime` + 统一时区 | `java.util.Date`、`Timestamp` |
| 金额 | `BigDecimal`，DB `decimal(18,2)` | `double`（0.1+0.2≠0.3） |
| 枚举 | 存 code（字符串或 int），不存 ordinal | `ordinal()` 一改顺序全错 |
| JSON | `json` 列 + Jackson TypeHandler | 存逗号字符串再 split |
| 布尔 | `tinyint(1)`，字段名 `is_xxx`/`xxx_flag` | `char(1)` 混用 Y/N 与 0/1 |
| 手机号等敏感 | 加密列 + 统一 TypeHandler | 各写各的加密 |

**时区**：JDBC URL 必须带 `serverTimezone=Asia/Shanghai`（或 `GMT%2B8`），
否则容器时区与数据库不一致时会整体偏移 8 小时。
