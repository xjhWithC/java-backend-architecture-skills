package __PACKAGE__.framework.web;

import __PACKAGE__.common.domain.BaseResult;
import __PACKAGE__.common.exception.BusinessException;
import __PACKAGE__.common.exception.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.BindException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.stream.Collectors;

/**
 * 全局异常出口：所有异常都转成 {@code BaseResult{code,msg,data}}。
 *
 * <p>HTTP 状态保持 200，前端只判 {@code code}（401/403 也走 HTTP 200 + 业务码）。
 * 校验失败统一 2002（见 references/api-contract.md §5）。
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<BaseResult<Void>> handleBusiness(BusinessException e) {
        log.warn("业务异常 code={} msg={}", e.getCode(), e.getMessage());
        return ResponseEntity.ok(BaseResult.fail(e.getCode(), e.getMessage()));
    }

    /** @RequestBody 校验失败与 query 参数绑定失败都走这里（MethodArgumentNotValidException 是 BindException 子类）。 */
    @ExceptionHandler(BindException.class)
    public ResponseEntity<BaseResult<Void>> handleBind(BindException e) {
        String message = e.getBindingResult().getFieldErrors().stream()
                .map(fieldError -> fieldError.getField() + " " + fieldError.getDefaultMessage())
                .collect(Collectors.joining("; "));
        if (message.isBlank()) {
            message = ErrorCode.VALIDATION_ERROR.getMessage();
        }
        log.warn("参数校验失败 traceId={} msg={}", MDC.get(TraceFilter.TRACE_ID), message);
        return ResponseEntity.ok(BaseResult.fail(ErrorCode.VALIDATION_ERROR.getCode(), message));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<BaseResult<Void>> handleMissingParameter(MissingServletRequestParameterException e) {
        return ResponseEntity.ok(BaseResult.fail(ErrorCode.VALIDATION_ERROR.getCode(), "缺少参数 " + e.getParameterName()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<BaseResult<Void>> handleUnreadableBody(HttpMessageNotReadableException e) {
        return ResponseEntity.ok(BaseResult.fail(ErrorCode.VALIDATION_ERROR.getCode(), "请求体格式错误"));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<BaseResult<Void>> handleAccessDenied(AccessDeniedException e) {
        log.warn("无操作权限 traceId={}", MDC.get(TraceFilter.TRACE_ID));
        return ResponseEntity.ok(BaseResult.fail(ErrorCode.FORBIDDEN.getCode(), ErrorCode.FORBIDDEN.getMessage()));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<BaseResult<Void>> handleUnexpected(Exception e) {
        // 只记服务端日志，对外只回通用消息：不把 SQL/堆栈/内部类名返回给前端
        log.error("未预期异常 traceId={}", MDC.get(TraceFilter.TRACE_ID), e);
        return ResponseEntity.ok(BaseResult.fail(ErrorCode.INTERNAL_ERROR.getCode(), ErrorCode.INTERNAL_ERROR.getMessage()));
    }
}
