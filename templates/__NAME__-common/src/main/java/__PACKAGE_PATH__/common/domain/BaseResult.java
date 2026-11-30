package __PACKAGE__.common.domain;

/**
 * 统一返回体：{@code {code, msg, data}}。
 *
 * <p>纪律（见技能 references/api-contract.md）：
 * <ul>
 *   <li>{@code code} 是业务结果，HTTP 状态只表达传输层；401 也用 HTTP 200 + {@code code=401}。</li>
 *   <li>{@code msg} 给人看、可变；{@code code} 给程序判、不可变。</li>
 *   <li>{@code data} 为 null 时不省略字段（固定 schema，前端不用做 {@code ?.} 防御）。</li>
 * </ul>
 */
public record BaseResult<T>(int code, String msg, T data) {

    public static <T> BaseResult<T> success(T data) {
        return new BaseResult<>(200, "ok", data);
    }

    public static <T> BaseResult<T> success() {
        return new BaseResult<>(200, "ok", null);
    }

    public static <T> BaseResult<T> fail(int code, String msg) {
        return new BaseResult<>(code, msg, null);
    }
}
