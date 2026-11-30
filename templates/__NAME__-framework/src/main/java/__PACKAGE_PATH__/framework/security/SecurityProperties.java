package __PACKAGE__.framework.security;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;

/**
 * security.* 配置。
 *
 * <p>生产环境必须用环境变量/配置中心覆盖 {@code secret}（HS256 至少 32 字节），
 * 并按需关闭/删除 demo 账号（见 README「配置」与 RUNBOOK）。
 */
@Component
@ConfigurationProperties(prefix = "security")
public class SecurityProperties {

    private static final Logger log = LoggerFactory.getLogger(SecurityProperties.class);

    /**
     * JWT HS256 签名密钥，至少 32 字节；禁止入库、入仓、入镜像。
     *
     * <p>默认留空，不提供可猜的兜底值：demo profile 由 {@link #init()} 现场生成随机密钥；
     * 其它 profile 留空即启动失败（fail fast），杜绝"忘了配也能跑"。
     */
    private String secret = "";

    @Autowired
    private Environment environment;

    private String issuer = "__NAME__";

    /** access token 有效期（分钟）。 */
    private long expireMinutes = 60;

    /** 内置演示账号：仅 demo；生产改为查库 + BCrypt + 删除本段配置。 */
    private Demo demo = new Demo();

    public byte[] secretBytes() {
        return secret.getBytes(StandardCharsets.UTF_8);
    }

    @PostConstruct
    void init() {
        String configured = secret == null ? "" : secret.trim();
        if (configured.isEmpty()) {
            if (!isDemoProfile()) {
                throw new IllegalStateException(
                        "security.secret 未配置：非 demo 环境必须设置环境变量 JWT_SECRET（HS256 至少 32 字节）");
            }
            this.secret = randomSecret();
            log.warn("security.secret 未配置，demo profile 使用本次进程随机生成的密钥：重启后所有 token 失效。");
            return;
        }
        if (configured.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("security.secret 太短：HS256 至少需要 32 字节");
        }
        this.secret = configured;
    }

    private boolean isDemoProfile() {
        return environment != null && Arrays.asList(environment.getActiveProfiles()).contains("demo");
    }

    private static String randomSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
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

        /** 演示账号开关：默认关闭，只有 demo profile（application-demo.yml）打开。 */
        private boolean enabled = false;

        private String username = "admin";

        private String password = "admin123";

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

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
