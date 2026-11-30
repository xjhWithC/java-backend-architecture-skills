package __PACKAGE__.framework.security.dto;

import java.util.List;

/**
 * 登录出参。{@code accessToken} 由前端放 {@code Authorization: Bearer <token>}。
 */
public record LoginResponse(String tokenType, String accessToken, long expiresIn, UserInfo user) {

    public record UserInfo(Long userId, String username, List<String> authorities) {
    }
}
