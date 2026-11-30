package __PACKAGE__.common.exception;

/**
 * 业务异常：Service 层唯一的业务失败出口，由全局异常处理器统一转成 {@code BaseResult}。
 *
 * <p>不要用 {@code RuntimeException} 裸抛业务错误，也不要把 SQL/堆栈/内部字段名放进 message。
 */
public class BusinessException extends RuntimeException {

    private final int code;

    public BusinessException(CodedError error) {
        this(error.getCode(), error.getMessage());
    }

    public BusinessException(CodedError error, String message) {
        this(error.getCode(), message);
    }

    public BusinessException(int code, String message) {
        super(message);
        this.code = code;
    }

    public BusinessException(String message) {
        this(ErrorCode.BAD_REQUEST.getCode(), message);
    }

    public int getCode() {
        return code;
    }
}
