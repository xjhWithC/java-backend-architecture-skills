-- ============================================================
-- demo profile 专用：H2 内存库（MODE=MySQL）建表脚本。
-- Flyway 在 demo 关闭；本文件由 spring.sql.init 在启动时执行，重启即重置。
-- 字段与 db/migration/V1__demo.sql 保持一致，只是去掉 MySQL 专有 COMMENT/ENGINE。
-- ============================================================
DROP TABLE IF EXISTS demo;

CREATE TABLE demo (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    name        VARCHAR(64)  NOT NULL,
    description VARCHAR(500) NULL,
    status      TINYINT      NOT NULL DEFAULT 1,
    deleted     BIGINT       NOT NULL DEFAULT 0,
    version     INT          NOT NULL DEFAULT 0,
    create_time DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uk_demo_name UNIQUE (name, deleted)
);
