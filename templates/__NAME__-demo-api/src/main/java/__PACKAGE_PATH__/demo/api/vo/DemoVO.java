package __PACKAGE__.demo.api.vo;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.LocalDateTime;

/**
 * demo 出参。出参一律 VO，不暴露 Entity（R5）。
 */
public record DemoVO(
        Long id,
        String name,
        String description,
        Integer status,
        @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss") LocalDateTime createTime,
        @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss") LocalDateTime updateTime) {
}
