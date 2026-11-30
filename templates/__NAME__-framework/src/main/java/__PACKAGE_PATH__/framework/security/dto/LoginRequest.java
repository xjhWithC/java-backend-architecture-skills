package __PACKAGE__.framework.security.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * 登录入参。校验失败由全局异常处理器统一转 2002。
 */
public record LoginRequest(
        @NotBlank(message = "用户名不能为空") String username,
        @NotBlank(message = "密码不能为空") String password) {
}
