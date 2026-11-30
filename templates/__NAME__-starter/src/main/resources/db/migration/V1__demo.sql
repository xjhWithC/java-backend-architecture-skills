-- ============================================================
-- demo 表（MySQL 8 / profile=local 由 Flyway 执行）
-- 逻辑删除：deleted=0 有效；删除时写 deleted=本行 id（墓碑），
--           配合 UNIQUE(name, deleted) 允许同名数据删除后重建。
-- demo profile（H2）用 db/demo/schema.sql，两边 DDL 保持字段一致。
-- ============================================================
CREATE TABLE IF NOT EXISTS demo (
    id          BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    name        VARCHAR(64)  NOT NULL COMMENT '名称',
    description VARCHAR(500) NULL COMMENT '描述',
    status      TINYINT      NOT NULL DEFAULT 1 COMMENT '1 启用 0 停用',
    deleted     BIGINT       NOT NULL DEFAULT 0 COMMENT '0 有效；=本行 id 表示已删除',
    version     INT          NOT NULL DEFAULT 0 COMMENT '乐观锁版本',
    create_time DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_demo_name (name, deleted)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '演示表';
