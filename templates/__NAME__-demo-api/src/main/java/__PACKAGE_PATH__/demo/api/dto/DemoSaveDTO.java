package __PACKAGE__.demo.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * demo 创建入参。
 *
 * <p>校验注解只做"格式"；业务规则（名称唯一等）在 Service 里判，见 references/api-contract.md §5。
 * 校验失败由全局异常处理器统一返回 code=2002 + 字段信息。
 */
public record DemoSaveDTO(
        @NotBlank(message = "名称不能为空")
        @Size(max = 64, message = "名称最长 64 个字符")
        String name,

        @Size(max = 500, message = "描述最长 500 个字符")
        String description) {
}
