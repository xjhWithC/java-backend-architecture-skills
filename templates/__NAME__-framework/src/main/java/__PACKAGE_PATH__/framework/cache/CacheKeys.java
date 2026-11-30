package __PACKAGE__.framework.cache;

/**
 * 缓存 key 命名空间集中处：形如 {@code 域:实体:标识}。
 *
 * <p>禁止在业务代码里手拼 key（改名/加环境前缀时会漏改，线上撞 key 极难排查）。
 */
public final class CacheKeys {

    private static final String PREFIX = "__NAME__:";

    private CacheKeys() {
    }

    public static String demo(Long id) {
        return PREFIX + "demo:demo:" + id;
    }
}
