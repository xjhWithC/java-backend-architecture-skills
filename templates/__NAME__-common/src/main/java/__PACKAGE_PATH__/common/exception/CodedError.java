package __PACKAGE__.common.exception;

/**
 * 可编码错误项：错误码 + 给人看的消息。
 *
 * <p>通用错误码在 {@link ErrorCode}；业务域错误码放各域 api 模块（如 DemoError），
 * 同一个语义只能有一个码。
 */
public interface CodedError {

    int getCode();

    String getMessage();
}
