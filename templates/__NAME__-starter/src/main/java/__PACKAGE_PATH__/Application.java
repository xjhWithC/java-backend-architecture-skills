package __PACKAGE__;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * __TITLE__ 启动类（starter 只做装配）。
 *
 * <p>模块依赖方向：starter → demo-service → demo-api / framework → common。
 * 反向依赖一次，这个模块就再也测不了（ArchitectureTest 会拦）。
 */
@SpringBootApplication
@MapperScan("__PACKAGE__.demo.mapper")
public class Application {

    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
