-- demo profile 种子数据（开箱即可分页/查询/删除演示）。
INSERT INTO demo (name, description, status, deleted, version, create_time, update_time) VALUES
    ('演示数据 · 知识库', 'demo profile 启动时自动写入', 1, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('演示数据 · 工单', '分页接口返回 PageResult', 1, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('演示数据 · 用户', '逻辑删除写入 deleted=本行 id', 1, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
