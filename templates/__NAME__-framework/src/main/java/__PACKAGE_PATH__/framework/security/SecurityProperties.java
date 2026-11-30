package __PACKAGE__.framework.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;

/**
 * security.* 配置。
 *
 * <p>生产环境必须用环境变量/配置中心覆盖 {@code secret}（HS256 至少 32 字节），
 * 并按需关闭/删除 demo 账号（见 README「配置」与 RUNBOOK）。
 */
@Component
@ConfigurationProperties(prefix = "security")
public class SecurityProperties {

    /** JWT HS256 签名密钥，至少 32 字节；禁止入库、入仓、入镜像。 */
    private String secret = "change-me-in-production-please-use-a-long-random-secret";

    private String issuer = "__NAME__";

    /** access token 有效期（分钟）。 */
    private long expireMinutes = 60;

    /** 内置演示账号：仅 demo；生产改为查库 + BCrypt + 删除本段配置。 */
    private Demo demo = new Demo();

    public byte[] secretBytes() {
        return secret.getBytes(StandardCharsets.UTF_8);
    }

    public String getSecret() {
        return secret;
    }

    public void setSecret(String secret) {
        this.secret = secret;
    }

    public String getIssuer() {
        return issuer;
    }

    public void setIssuer(String issuer) {
        this.issuer = issuer;
    }

    public long getExpireMinutes() {
        return expireMinutes;
    }

    public void setExpireMinutes(long expireMinutes) {
        this.expireMinutes = expireMinutes;
    }

    public Demo getDemo() {
        return demo;
    }

    public void setDemo(Demo demo) {
        this.demo = demo;
    }

    public static class Demo {

        private String username = "admin";

        private String password = "admin123";

        public String getUsername() {
            return username;
        }

        public void setUsername(String username) {
            this.username = username;
        }

        public String getPassword() {
            return password;
        }

        public void setPassword(String password) {
            this.password = password;
        }
    }
}
