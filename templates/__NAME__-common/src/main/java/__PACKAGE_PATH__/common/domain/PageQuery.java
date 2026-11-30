package __PACKAGE__.common.domain;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/**
 * 分页入参基类。
 *
 * <p>R12：分页必须服务端 + 上限 100 条。{@link #normalize()} 是防御性归一：
 * 即使校验被绕过（例如内部调用），也不会一次拖全表。
 */
public class PageQuery {

    @Min(value = 1, message = "page 最小为 1")
    private int page = 1;

    @Min(value = 1, message = "size 最小为 1")
    @Max(value = 100, message = "size 最大为 100")
    private int size = 10;

    public int getPage() {
        return page;
    }

    public void setPage(int page) {
        this.page = page;
    }

    public int getSize() {
        return size;
    }

    public void setSize(int size) {
        this.size = size;
    }

    /** SQL 偏移量；深分页（page > 1000）应改游标，见 references/api-contract.md。 */
    public int getOffset() {
        return (page - 1) * size;
    }

    public void normalize() {
        this.page = Math.max(this.page, 1);
        this.size = Math.min(Math.max(this.size, 1), 100);
    }
}
