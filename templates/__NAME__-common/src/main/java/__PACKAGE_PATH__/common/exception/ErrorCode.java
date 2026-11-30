package __PACKAGE__.common.exception;

/**
 * 通用错误码字典。
 *
 * <p>分段（见技能 references/api-contract.md）：
 * 200 成功 · 400–499 通用客户端错 · 500 未预期服务端错 · 1000–1999 认证授权 ·
 * 2000–2999 参数与校验 · 5000–5999 业务域错误。
 *
 * <p>码一旦上线不复用、不改语义；业务域码不要塞进这里。
 */
public enum ErrorCode implements CodedError {

    BAD_REQUEST(400, "请求参数错误"),
    UNAUTHORIZED(401, "未登录或登录已过期"),
    FORBIDDEN(403, "没有操作权限"),
    RATE_LIMITED(429, "请求过于频繁，请稍后再试"),
    INTERNAL_ERROR(500, "服务内部错误"),
    VALIDATION_ERROR(2002, "参数校验失败");

    private final int code;
    private final String message;

    ErrorCode(int code, String message) {
        this.code = code;
        this.message = message;
    }

    @Override
    public int getCode() {
        return code;
    }

    @Override
    public String getMessage() {
        return message;
    }
}
