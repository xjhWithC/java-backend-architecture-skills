package __PACKAGE__.demo.mapper;

import __PACKAGE__.demo.domain.Demo;
import com.mybatisflex.core.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.util.List;

/**
 * demo 数据访问（基础设施层）。
 *
 * <p>纪律：禁止 {@code select *}（R8）；逻辑删除查询必带 {@code deleted = 0}（R9）；
 * 分页 SQL 用 {@code LIMIT ? OFFSET ?}（MySQL 8 与 H2 MySQL 模式都支持）。
 * 注解 SQL 只做数据访问，不含业务判断。
 */
public interface DemoMapper extends BaseMapper<Demo> {

    @Select("""
            SELECT id, name, description, status, deleted, version, create_time, update_time
              FROM demo
             WHERE deleted = 0
               AND (#{keyword} = '' OR name LIKE CONCAT('%', #{keyword}, '%'))
             ORDER BY id DESC
             LIMIT #{size} OFFSET #{offset}
            """)
    List<Demo> selectPage(@Param("keyword") String keyword, @Param("offset") int offset, @Param("size") int size);

    @Select("""
            SELECT COUNT(*)
              FROM demo
             WHERE deleted = 0
               AND (#{keyword} = '' OR name LIKE CONCAT('%', #{keyword}, '%'))
            """)
    long countPage(@Param("keyword") String keyword);

    @Select("""
            SELECT id, name, description, status, deleted, version, create_time, update_time
              FROM demo
             WHERE id = #{id}
               AND deleted = 0
            """)
    Demo selectActiveById(@Param("id") Long id);

    @Select("SELECT COUNT(*) FROM demo WHERE deleted = 0 AND name = #{name}")
    long countActiveByName(@Param("name") String name);

    @Update("UPDATE demo SET deleted = id, update_time = CURRENT_TIMESTAMP WHERE id = #{id} AND deleted = 0")
    int softDelete(@Param("id") Long id);
}
