# 认证与安全（无状态 JWT / 双闸 / 越权）

> 目标：**未登录进不来、无权限改不动、越权看不到别人的数据、令牌泄露有兜底**。

## 目录
- 1. 无状态认证链路
- 2. 过滤器链顺序
- 3. 令牌设计
- 4. 匿名白名单的两种做法
- 5. 权限双闸
- 6. 数据权限（行级）——最容易出事的地方
- 7. 越权四型与防护
- 8. 密钥与敏感信息
- 9. 其他红线

---

## 1. 无状态认证链路

```
请求 → CorsFilter → AuthFilter（解析 Bearer → 验签 → 版本 → 黑名单 → 写 SecurityContext）
     → AuthorizationFilter（@PreAuthorize 判定）
     → Controller（取当前用户）
```

**关键点**：认证只发生在 `AuthFilter`，**业务代码不许再解析 token**。
当前用户统一从 `SecurityContext` 取（封装成 `UserContext.current()`）。

```java
public class AuthFilter extends OncePerRequestFilter {
    protected void doFilterInternal(req, res, chain) {
        String header = req.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            Payload p = jwt.parse(header.substring(7));      // 验签 + exp
            if (p.version() == props.getVersion() && !blacklist.contains(p)) {
                var auth = new UsernamePasswordAuthenticationToken(loginUser, null, authorities);
                SecurityContextHolder.getContext().setAuthentication(auth);
                MDC.put("userId", loginUser.id());
            }
        }
        try { chain.doFilter(req, res); } finally { MDC.remove("userId"); }
    }
}
```

**失败不要在这里抛**：交给 `AuthenticationEntryPoint` 统一输出 `{code:401}`，否则异常类型会五花八门。

---

## 2. 过滤器链顺序

| 顺序 | 过滤器 | 失败表现 |
|---|---|---|
| 1 | CORS | 预检 403，前端只看到 network error |
| 2 | 请求体/大小限制 | 大包直接拒绝 |
| 3 | 认证（AuthFilter） | 401 |
| 4 | 授权（方法级 `@PreAuthorize`） | 403 |
| 5 | 限流 | 429 |
| 6 | 幂等 | 重复请求返回首次结果 |
| 7 | 审计/日志 | 只记录，不影响主流程 |

**反例**：把限流放在认证前 —— 未登录请求也能把 Redis 打满。

---

## 3. 令牌设计

| 令牌 | 存放 | 有效期 | 载荷 | 用途 |
|---|---|---|---|---|
| access | 内存 / `Authorization` 头 | 15–30 min | userId、version、类型、角色 | 访问 |
| refresh | `HttpOnly` Cookie | 1–30 天 | 令牌 id、userId、轮换次数 | 续期 |

**版本号机制**：`security.version` 写进令牌；改密/强制下线时把全局版本 +1，所有旧票立即失效。
比"逐个拉黑"简单可靠。

**黑名单**：登出时把 `userId + iat` 写 Redis，TTL = 剩余有效期。不要用"全量用户加入黑名单"。

**刷新轮换**：每次刷新签发新 refresh 并作废旧 id；`refreshTimes` 超上限强制重新登录。

---

## 4. 匿名白名单的两种做法

| 做法 | 优点 | 缺点 | 适用 |
|---|---|---|---|
| 注解扫描（`@Anonymous` + 启动时扫描 URL） | 新增接口不用改配置；不易漏 | 依赖框架扫描逻辑 | ✅ 推荐 |
| 配置文件列 URL | 直观 | 漏配就是 401；改 URL 要改两处 | 少量固定接口 |

**判据**：新增一个匿名接口，不改配置能不能生效？不能 → 说明白名单是硬编码的，迟早漏。

**匿名接口也要限流**：登录、验证码、短信是攻击面。

---

## 5. 权限双闸

| 闸 | 位置 | 作用 | 失败后果 |
|---|---|---|---|
| 接口级 | `@PreAuthorize("hasAuthority('order:delete')")` | 挡住直接调用 | 越权操作 |
| 数据级 | 查询条件注入 dept/user 范围 | 挡住"看到别人的" | 数据泄露 |

**只做前者 = 只挡了一半**。绝大多数真实事故是"接口有权限，但查到了别人的数据"。

---

## 6. 数据权限（行级）

```java
// 统一入口：所有业务查询都从这里构造 wrapper
public <T> QueryWrapper scoped(QueryWrapper w, Long userId) {
    DataScope scope = scopeResolver.resolve(userId);   // SELF / DEPT / DEPT_AND_CHILD / ALL
    return switch (scope.type()) {
        case ALL -> w;
        case SELF -> w.eq("create_by", userId);
        case DEPT -> w.in("dept_id", scope.deptIds());
        case DEPT_AND_CHILD -> w.in("dept_id", scope.deptAndChildIds());
    };
}
```

| 坑 | 说明 |
|---|---|
| 每个 Mapper 手写条件 | 必有遗漏；必须统一入口 |
| 只过滤列表不过滤详情 | `GET /order/{id}` 直接能看别人的 |
| 导出接口忘了过滤 | 导出是泄露重灾区 |
| 计数接口忘了过滤 | 总数泄露也有价值 |
| 管理员范围写死 | 管理员应该走 `ALL`，不要特判散落各处 |

**判据**：用 A 部门账号，把 B 部门的数据 id 直接拼进 URL，应当 403 或 404（不能是"查到了"）。

### 强制入口（不做这一步，上面这条判据 100% 会漏）

`scoped()` 只是约定，靠人每次记得调。要把它变成约束，二选一：

1. **MyBatis `Interceptor`（推荐）**：业务查询标 `@DataScope(table = "demo")`，拦截器在 `StatementHandler` 前改写 SQL；
   **未标注 `@DataScope` 的业务 Mapper 方法直接抛异常**（默认拒绝，而不是默认放行）。
2. **ArchUnit 兜底**：禁止 service 直接调 `selectById` / `selectList` / `@Select`，
   只允许走 `XxxRepository.scopedPage(...)` 这类唯一入口。

**缓存也必须带范围**：`CacheKeys.demo(id)` 这种不含 user/dept 的 key 会跨用户串数据，
key 必须并入 scope（如 `demo:{tenant}:{dept}:{id}`），否则缓存命中路径会绕过所有 wrapper。

**验收要写成集成测试**：`A 账号 + B 的 id` 断言 403/404，而不是靠 code review 看有没有调 `scoped`。


---

## 7. 越权四型

| 类型 | 例子 | 防护 |
|---|---|---|
| 水平越权 | 改 `orderId` 看别人订单 | 查询条件带 `owner/dept`；或校验归属后再查 |
| 垂直越权 | 普通用户调管理接口 | 接口级权限注解 + 角色校验 |
| 未授权访问 | 接口忘了加鉴权 | 默认全部需要登录，白名单显式声明 |
| 参数越权 | 前端传 `roleId` 提权 | 服务端从令牌取角色，**不接受前端传角色** |

**统一原则**：**任何"谁是操作人、他有什么权限"都不从前端参数来。**

---

## 8. 密钥与敏感信息

| 项 | 规则 |
|---|---|
| 密钥存放 | 环境变量 / 配置中心 / K8s Secret；**禁止**入库、入仓、入镜像 |
| 密钥轮换 | 至少支持双密钥并存（新旧都能验签）再切换 |
| 日志 | 手机号、身份证、密码、令牌、Cookie 一律脱敏 |
| 出参 | 手机号 `138****8000`；身份证只留后 4 位 |
| 异常 | 不把 SQL/堆栈/内部类名返回给前端 |
| 配置 | 生产禁止 `show-sql=true`、禁止 actuator 暴露 `env/heapdump` |
| 依赖 | 定期 `dependency-check`，高危 CVE 阻断发布 |

---

## 9. 其他红线

1. CORS 生产环境**不许** `allowedOrigins=*` 且 `allowCredentials=true`（浏览器会拒绝，且是配置错误信号）。
2. 文件下载必须鉴权 + 防目录穿越（`../`）。
3. 所有外部输入（含 header、文件名、排序字段）都要当不可信处理。
4. 定时任务多实例必须加锁，否则重复执行。
5. 反序列化（Jackson）禁止开 `enableDefaultTyping`。
