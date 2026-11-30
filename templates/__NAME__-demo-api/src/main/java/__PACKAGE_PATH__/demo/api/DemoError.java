package __PACKAGE__.demo.api;

import __PACKAGE__.common.exception.CodedError;

/**
 * demo 域错误码（5000–5999 业务域段）。
 *
 * <p>同一个语义只能有一个码；码一旦上线不复用、不改语义。Controller/Service 里禁止出现魔法数字。
 */
public enum DemoError implements CodedError {

    DEMO_NOT_FOUND(5001, "演示数据不存在或已删除"),
    DEMO_NAME_DUPLICATED(5002, "演示数据名称已存在"),
    DEMO_CREATE_FAILED(5003, "演示数据创建失败");

    private final int code;
    private final String message;

    DemoError(int code, String message) {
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
