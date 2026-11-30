package __PACKAGE__.framework.security;

import __PACKAGE__.common.exception.BusinessException;
import __PACKAGE__.common.exception.ErrorCode;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.util.List;

/**
 * 当前用户统一入口：业务代码一律从这里取，不要自己解析 token。
 *
 * <p>认证只发生在过滤器链（Spring Security 的 BearerTokenAuthenticationFilter），
 * 控制器/服务层只读 SecurityContext。
 */
public final class UserContext {

    private UserContext() {
    }

    public static LoginUser current() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken jwtAuthentication) || !jwtAuthentication.isAuthenticated()) {
            return null;
        }
        Jwt jwt = jwtAuthentication.getToken();
        List<String> authorities = jwtAuthentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .toList();
        Object userIdClaim = jwt.getClaim("userId");
        Long userId = userIdClaim instanceof Number number ? number.longValue() : null;
        return new LoginUser(userId, jwt.getClaimAsString("username"), authorities);
    }

    public static LoginUser require() {
        LoginUser loginUser = current();
        if (loginUser == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        return loginUser;
    }

    public static Long userId() {
        return require().userId();
    }
}
