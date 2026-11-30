package __PACKAGE__.framework.security;

import __PACKAGE__.common.domain.BaseResult;
import __PACKAGE__.framework.security.dto.LoginRequest;
import __PACKAGE__.framework.security.dto.LoginResponse;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 认证接口（接入层只做绑定/校验/调用，不写业务分支）。
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public BaseResult<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        return BaseResult.success(authService.login(request));
    }

    @GetMapping("/me")
    public BaseResult<LoginResponse.UserInfo> me() {
        return BaseResult.success(authService.currentUser());
    }
}
