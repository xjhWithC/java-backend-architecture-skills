package __PACKAGE__.demo.api.vo;

import java.time.LocalDateTime;

/**
 * demo 出参。出参一律 VO，不暴露 Entity（R5）。
 */
public record DemoVO(
        Long id,
        String name,
        String description,
        Integer status,
        LocalDateTime createTime,
        LocalDateTime updateTime) {
}
