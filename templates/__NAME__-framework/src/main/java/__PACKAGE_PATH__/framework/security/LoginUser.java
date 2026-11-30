package __PACKAGE__.framework.security;

import java.util.List;

/**
 * 当前登录人（只读）。放在 SecurityContext 的认证对象里派生，全链路只读。
 */
public record LoginUser(Long userId, String username, List<String> authorities) {

    public boolean hasAuthority(String authority) {
        return authorities != null && authorities.contains(authority);
    }
}
