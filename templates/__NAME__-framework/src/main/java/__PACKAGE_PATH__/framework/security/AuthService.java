package __PACKAGE__.framework.security;

import __PACKAGE__.common.exception.BusinessException;
import __PACKAGE__.common.exception.ErrorCode;
import __PACKAGE__.framework.security.dto.LoginRequest;
import __PACKAGE__.framework.security.dto.LoginResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * 认证服务。
 *
 * <p>骨架内置一个 demo 账号（admin/admin123，BCrypt 校验），用于让安全链路开箱可跑；
 * **该账号只在 demo profile 生效**（`security.demo.enabled`），其它 profile 调用登录一律 401。
 * 接入真实用户体系时把 {@link #login} 换成查库 + 失败计数 + 锁定策略，其余链路（JWT 签发、
 * 方法级权限、{@link UserContext}）不需要改。
 *
 * <p>登录失败统一返回 401 业务码，不区分"账号不存在/密码错误"（防账号枚举）。
 */
@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    /** demo 账号的接口级权限：与 DemoController 上的 @PreAuthorize 对应。 */
    private static final List<String> DEMO_AUTHORITIES = List.of("demo:view", "demo:create", "demo:delete", "ROLE_ADMIN");
    private static final long DEMO_USER_ID = 1L;

    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;
    private final SecurityProperties securityProperties;
    private final String demoPasswordHash;

    public AuthService(JwtService jwtService, PasswordEncoder passwordEncoder, SecurityProperties securityProperties) {
        this.jwtService = jwtService;
        this.passwordEncoder = passwordEncoder;
        this.securityProperties = securityProperties;
        // 启动时对配置里的 demo 密码做一次 BCrypt，避免把明文哈希写死在代码里
        this.demoPasswordHash = passwordEncoder.encode(securityProperties.getDemo().getPassword());
    }

    public LoginResponse login(LoginRequest request) {
        if (!securityProperties.getDemo().isEnabled()) {
            // 只有 demo profile 会打开演示账号；其它 profile 一律拒绝，避免公开后门。
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "演示账号未启用");
        }
        String username = request.username() == null ? "" : request.username().trim();
        String password = request.password() == null ? "" : request.password();
        boolean matched = securityProperties.getDemo().getUsername().equals(username)
                && passwordEncoder.matches(password, demoPasswordHash);
        if (!matched) {
            log.warn("登录失败 username={}", username);
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "用户名或密码错误");
        }

        JwtService.IssuedToken issuedToken = jwtService.issue(username, DEMO_USER_ID, DEMO_AUTHORITIES);
        long expiresIn = Duration.between(Instant.now(), issuedToken.expiresAt()).toSeconds();
        log.info("登录成功 username={}", username);
        return new LoginResponse("Bearer", issuedToken.token(), expiresIn,
                new LoginResponse.UserInfo(DEMO_USER_ID, username, DEMO_AUTHORITIES));
    }

    public LoginResponse.UserInfo currentUser() {
        LoginUser loginUser = UserContext.require();
        return new LoginResponse.UserInfo(loginUser.userId(), loginUser.username(), loginUser.authorities());
    }
}
