package __PACKAGE__.demo.domain;

import com.mybatisflex.annotation.Id;
import com.mybatisflex.annotation.KeyType;
import com.mybatisflex.annotation.Table;

import java.time.LocalDateTime;

/**
 * demo 实体（领域层）。
 *
 * <p>逻辑删除约定（R9）：{@code deleted = 0} 有效；删除时写 {@code deleted = 本行 id}（墓碑），
 * 这样 {@code UNIQUE(name, deleted)} 允许同名数据删除后重建。
 *
 * <p>时间字段统一 {@link LocalDateTime}（R14），金额才用 BigDecimal（本示例无金额）。
 */
@Table("demo")
public class Demo {

    @Id(keyType = KeyType.Auto)
    private Long id;

    private String name;

    private String description;

    /** 1 启用 · 0 停用 */
    private Integer status;

    /** 0 有效；= 本行 id 表示已删除（墓碑） */
    private Long deleted;

    /** 乐观锁版本（R10） */
    private Integer version;

    private LocalDateTime createTime;

    private LocalDateTime updateTime;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public Integer getStatus() {
        return status;
    }

    public void setStatus(Integer status) {
        this.status = status;
    }

    public Long getDeleted() {
        return deleted;
    }

    public void setDeleted(Long deleted) {
        this.deleted = deleted;
    }

    public Integer getVersion() {
        return version;
    }

    public void setVersion(Integer version) {
        this.version = version;
    }

    public LocalDateTime getCreateTime() {
        return createTime;
    }

    public void setCreateTime(LocalDateTime createTime) {
        this.createTime = createTime;
    }

    public LocalDateTime getUpdateTime() {
        return updateTime;
    }

    public void setUpdateTime(LocalDateTime updateTime) {
        this.updateTime = updateTime;
    }
}
