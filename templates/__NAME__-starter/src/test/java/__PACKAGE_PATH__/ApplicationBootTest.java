package __PACKAGE__;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 端到端冒烟测试（RANDOM_PORT + demo profile）：
 * 健康检查 → 登录拿 token → 带 token 分页；以及 401 / 2002 / 创建+逻辑删除。
 *
 * <p>第一次跑就要绿：这是骨架的"能跑"判据，跑不绿说明交付物是假的。
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("demo")
class ApplicationBootTest {

    private static final String DEMO_USERNAME = "admin";
    private static final String DEMO_PASSWORD = "admin123";

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    void health_login_and_page_flow() {
        ResponseEntity<String> health = restTemplate.getForEntity("/actuator/health", String.class);
        assertThat(health.getStatusCode().value()).isEqualTo(200);
        assertThat(health.getBody()).contains("\"status\":\"UP\"");

        String token = login();
        ResponseEntity<JsonNode> list = restTemplate.exchange("/api/v1/demos?page=1&size=10",
                HttpMethod.GET, new HttpEntity<>(bearer(token)), JsonNode.class);

        assertThat(list.getStatusCode().value()).isEqualTo(200);
        JsonNode body = list.getBody();
        assertThat(body).isNotNull();
        assertThat(body.path("code").asInt()).isEqualTo(200);
        JsonNode data = body.path("data");
        assertThat(data.path("total").asLong()).isGreaterThanOrEqualTo(3);
        assertThat(data.path("page").asInt()).isEqualTo(1);
        assertThat(data.path("size").asInt()).isEqualTo(10);
        assertThat(data.path("records").isArray()).isTrue();
        assertThat(data.path("records").size()).isGreaterThanOrEqualTo(3);
        assertThat(data.path("records").get(0).path("name").asText()).isNotBlank();
    }

    @Test
    void unauthorized_request_returns_code_401() {
        ResponseEntity<JsonNode> response = restTemplate.getForEntity("/api/v1/demos?page=1&size=10", JsonNode.class);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().path("code").asInt()).isEqualTo(401);
    }

    @Test
    void validation_error_returns_code_2002() {
        String token = login();
        ResponseEntity<JsonNode> response = restTemplate.exchange("/api/v1/demos", HttpMethod.POST,
                new HttpEntity<>(Map.of("name", ""), bearer(token)), JsonNode.class);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().path("code").asInt()).isEqualTo(2002);
        assertThat(response.getBody().path("msg").asText()).contains("name");
    }

    @Test
    void create_and_soft_delete_flow() {
        String token = login();
        String name = "验收数据-" + System.currentTimeMillis();

        ResponseEntity<JsonNode> created = restTemplate.exchange("/api/v1/demos", HttpMethod.POST,
                new HttpEntity<>(Map.of("name", name, "description", "集成测试创建"), bearer(token)), JsonNode.class);
        assertThat(created.getBody()).isNotNull();
        assertThat(created.getBody().path("code").asInt()).isEqualTo(200);
        long id = created.getBody().path("data").path("id").asLong();
        assertThat(id).isPositive();

        ResponseEntity<JsonNode> detail = restTemplate.exchange("/api/v1/demos/" + id, HttpMethod.GET,
                new HttpEntity<>(bearer(token)), JsonNode.class);
        assertThat(detail.getBody()).isNotNull();
        assertThat(detail.getBody().path("code").asInt()).isEqualTo(200);
        assertThat(detail.getBody().path("data").path("name").asText()).isEqualTo(name);

        ResponseEntity<JsonNode> deleted = restTemplate.exchange("/api/v1/demos/" + id, HttpMethod.DELETE,
                new HttpEntity<>(bearer(token)), JsonNode.class);
        assertThat(deleted.getBody()).isNotNull();
        assertThat(deleted.getBody().path("code").asInt()).isEqualTo(200);

        ResponseEntity<JsonNode> afterDelete = restTemplate.exchange("/api/v1/demos/" + id, HttpMethod.GET,
                new HttpEntity<>(bearer(token)), JsonNode.class);
        assertThat(afterDelete.getBody()).isNotNull();
        assertThat(afterDelete.getBody().path("code").asInt()).isEqualTo(5001);
    }

    private String login() {
        ResponseEntity<JsonNode> response = restTemplate.postForEntity("/api/v1/auth/login",
                Map.of("username", DEMO_USERNAME, "password", DEMO_PASSWORD), JsonNode.class);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().path("code").asInt()).isEqualTo(200);
        String token = response.getBody().path("data").path("accessToken").asText();
        assertThat(token).isNotBlank();
        return token;
    }

    private HttpHeaders bearer(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }
}
