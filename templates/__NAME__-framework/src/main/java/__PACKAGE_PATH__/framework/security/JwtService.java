package __PACKAGE__.framework.security;

import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;

/**
 * JWT 签发与校验：Spring Security 自带 Nimbus（HS256），不引第三方 JWT 库。
 *
 * <p>access token 的 claims 至少带 {@code username} 与 {@code authorities}；
 * 业务代码不要直接解析 token，取当前用户用 {@link UserContext}。
 */
@Component
public class JwtService {

    static final String CLAIM_USERNAME = "username";
    static final String CLAIM_USER_ID = "userId";
    static final String CLAIM_AUTHORITIES = "authorities";

    private final JwtEncoder jwtEncoder;
    private final JwtDecoder jwtDecoder;
    private final SecurityProperties properties;

    public JwtService(JwtEncoder jwtEncoder, JwtDecoder jwtDecoder, SecurityProperties properties) {
        this.jwtEncoder = jwtEncoder;
        this.jwtDecoder = jwtDecoder;
        this.properties = properties;
    }

    public IssuedToken issue(String username, Long userId, List<String> authorities) {
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(properties.getExpireMinutes() * 60);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(properties.getIssuer())
                .issuedAt(now)
                .expiresAt(expiresAt)
                .subject(username)
                .claim(CLAIM_USERNAME, username)
                .claim(CLAIM_USER_ID, userId)
                .claim(CLAIM_AUTHORITIES, authorities)
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        String token = jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new IssuedToken(token, expiresAt);
    }

    /** 供需要显式校验的场景使用；一般鉴权链路不需要调用。 */
    public Jwt decode(String token) {
        return jwtDecoder.decode(token);
    }

    public record IssuedToken(String token, Instant expiresAt) {
    }
}
