package __PACKAGE__.demo.api.dto;

import __PACKAGE__.common.domain.PageQuery;
import jakarta.validation.constraints.Size;

/**
 * demo 分页查询入参：继承通用分页（page/size 上限 100），业务过滤条件放本类。
 */
public class DemoQuery extends PageQuery {

    @Size(max = 64, message = "keyword 最长 64 个字符")
    private String keyword;

    public String getKeyword() {
        return keyword;
    }

    public void setKeyword(String keyword) {
        this.keyword = keyword;
    }
}
