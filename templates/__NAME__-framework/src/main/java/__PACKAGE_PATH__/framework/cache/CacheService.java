package __PACKAGE__.framework.cache;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 缓存门面：默认进程内实现（ConcurrentHashMap + TTL），单机 demo 零依赖。
 *
 * <p>接入 Redis（生产推荐）：加 {@code spring-boot-starter-data-redis}，把本类改成委托
 * {@code StringRedisTemplate}（序列化用 JSON），方法签名不变，业务代码零改动。
 * 接入方式见技能 DEPENDENCIES.md「可选依赖」。
 *
 * <p>R16：key 必须带命名空间（见 {@link CacheKeys}）；空值也要缓存（TTL ≤ 5min）。
 */
@Component
public class CacheService {

    private final Map<String, Entry> store = new ConcurrentHashMap<>();

    public <T> T get(String key, Class<T> type) {
        Entry entry = store.get(key);
        if (entry == null) {
            return null;
        }
        if (entry.expireAt() != null && entry.expireAt().isBefore(Instant.now())) {
            store.remove(key, entry);
            return null;
        }
        return type.isInstance(entry.value()) ? type.cast(entry.value()) : null;
    }

    public void set(String key, Object value, Duration ttl) {
        store.put(key, new Entry(value, ttl == null ? null : Instant.now().plus(ttl)));
    }

    public void delete(String key) {
        store.remove(key);
    }

    /** 空值缓存：防穿透（TTL 建议 ≤5min），值为哨兵对象。 */
    public void setNull(String key, Duration ttl) {
        set(key, NullValue.INSTANCE, ttl);
    }

    public boolean isNullValue(String key) {
        return store.get(key) != null && store.get(key).value() == NullValue.INSTANCE;
    }

    public int size() {
        return store.size();
    }

    private record Entry(Object value, Instant expireAt) {
    }

    private enum NullValue {
        INSTANCE
    }
}
