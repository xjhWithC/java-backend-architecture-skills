package __PACKAGE__.common.domain;

import java.util.List;

/**
 * 分页返回体：{@code {records, total, page, size}}。
 *
 * <p>count 与 list 条件必须一致，否则会出现"共 100 条，翻到第 6 页空了"。
 */
public record PageResult<T>(List<T> records, long total, int page, int size) {

    public static <T> PageResult<T> of(List<T> records, long total, int page, int size) {
        return new PageResult<>(records, total, page, size);
    }

    public static <T> PageResult<T> empty(int page, int size) {
        return new PageResult<>(List.of(), 0L, page, size);
    }
}
