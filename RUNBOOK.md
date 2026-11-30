# RUNBOOK — 从零到跑通（Windows / macOS / Linux）

> 目标：在**一台干净电脑**上，用一条命令生成可构建、可启动、可测试的 Spring Boot 多模块骨架，
> 再用 `mvnw` 自证，不依赖本机预装 Maven。
>
> 适用技能版本：v2.0（可执行层）。规则正文见 `SKILL.md` 与 `references/`，本文件只管「怎么跑」。

---

## 0. 前置检查（先跑体检，别凭记忆）

```bash
node <技能目录>/scripts/doctor.mjs
node <技能目录>/scripts/doctor.mjs --json     # 给 AI / CI 用
```

| 必需 | 版本 | 说明 |
|---|---|---|
| JDK | **17 或 21** | 构建与运行都要；Spring Boot 3.5 不支持 17 以下 |
| Node.js | ≥ 20 | **仅脚手架/门禁脚本用**；构建运行不需要 Node |
| 网络 | 可访问 Maven 仓库 | 首次构建要下载 Maven 3.9.9 与依赖（之后走本地 `~/.m2`） |

`git`、Maven 镜像可达性属于建议项，缺失不阻塞；`doctor` 只在「生成工程内缺 mvnw」时判失败。

### 安装 JDK 17

- **Windows（PowerShell）**：`winget install --id Microsoft.OpenJDK.17 -e`（或 Eclipse Temurin 17）。
  安装后设置：
  ```powershell
  $env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-17.0.19.10-hotspot"   # 按实际路径改
  $env:Path = "$env:JAVA_HOME\bin;$env:Path"
  java -version
  ```
- **macOS**：`brew install openjdk@17`，然后 `export JAVA_HOME=$(/usr/libexec/java_home -v 17)`。
- **Linux（Debian/Ubuntu）**：`sudo apt install -y openjdk-17-jdk`；`export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64`。

> 只有 JDK 21？也能跑：把 `JAVA_HOME` 指向 21 即可（骨架只用 Java 17 语法，`maven.compiler.release=17`）。

### 复制技能到用户级技能目录（可选）

```bash
# 让任意工作目录都能找到技能（Agent 工具链的约定位置，按你的工具实际路径调整）
mkdir -p ~/.agents/skills
cp -r java-backend-architecture ~/.agents/skills/
```

Windows 对应 `%USERPROFILE%\.agents\skills\java-backend-architecture`。

---

## 1. 生成工程（一条命令）

在**你的工作目录**执行（`--dir` 指向要生成的目录，不存在会自动创建）：

```bash
node <技能目录>/scripts/scaffold.mjs --dir my-app --name my-app --title "我的系统" --dry   # 先看清单
node <技能目录>/scripts/scaffold.mjs --dir my-app --name my-app --title "我的系统"         # 真生成
```

常用参数：

| 参数 | 默认 | 说明 |
|---|---|---|
| `--dir` | `.` | 生成目标目录 |
| `--name` | `demo-app` | 工程名/模块前缀：小写字母开头，可含数字与 `-` |
| `--title` | 同 name | 工程标题（可中文，不能含 `< > &`） |
| `--group` | `com.example` | Maven groupId |
| `--package` | `com.example.<name去符号小写>` | Java 基础包名 |
| `--version` | `0.1.0` | 工程版本 |
| `--dry` | 关 | 只打印将生成的文件，不写盘 |
| `--force` | 关 | 覆盖已存在同名文件；**默认跳过并提示**（幂等） |

生成后结构见工程内 `README.md`；核心是 5 个模块：`common / framework / demo-api / demo-service / starter`。

### 关于 `mvnw` 与 Maven Wrapper

- 生成工程自带 `mvnw`（macOS/Linux）、`mvnw.cmd`（Windows）与 `.mvn/wrapper/maven-wrapper.properties`，
  指向 **Maven 3.9.9**；
- 第一次执行会下载 Maven 发行包（约 9MB）到 `~/.m2/wrapper/`，之后直接复用；
- **不需要**本机安装 Maven；也不需要单独配 `PATH`。

---

## 2. 构建与测试（自证「真的能构建」）

```powershell
# Windows PowerShell
cd my-app
.\mvnw.cmd -B -DskipTests package      # G1 编译 + 打可执行 jar
.\mvnw.cmd -B test                     # G2 单测 + G3 ArchUnit，全绿才算过
```

```bash
# macOS / Linux
cd my-app
chmod +x mvnw            # 首次可能需要
./mvnw -B -DskipTests package
./mvnw -B test
```

成功标志：`starter/target/my-app-starter-0.1.0.jar` 存在，`mvnw test` 输出 `BUILD SUCCESS` 且测试数 > 0。

> 若 `mvnw test` 显示 `Tests run: 0`：说明 surefire 退回 2.x（JUnit 5 不被识别）。
> 检查父 POM 是否固定 `maven-surefire-plugin` 3.x（骨架默认 3.5.4）。

---

## 3. 启动 demo（默认 profile，零外部依赖）

```powershell
java -jar my-app-starter/target/my-app-starter-0.1.0.jar
# 或前台调试：.\mvnw.cmd -B -pl my-app-starter -am spring-boot:run
```

看到 `Started Application` 后，另开终端：

```powershell
# 1) 健康检查 → {"status":"UP",...}
curl.exe http://127.0.0.1:8088/actuator/health

# 2) 登录拿 token（demo 账号 admin / admin123）
curl.exe -X POST http://127.0.0.1:8088/api/v1/auth/login `
  -H "Content-Type: application/json" `
  -d '{\"username\":\"admin\",\"password\":\"admin123\"}'

# 3) 带 token 分页（把 <token> 换成上一步 data.accessToken）
curl.exe "http://127.0.0.1:8088/api/v1/demos?page=1&size=10" -H "Authorization: Bearer <token>"

# 4) 未带 token：应返回 HTTP 200 + {"code":401,...}（契约：前端只判 code）
curl.exe "http://127.0.0.1:8088/api/v1/demos"
```

macOS/Linux 把 `curl.exe` 换成 `curl`，续行符换成 `\`。

**demo 的边界（必须知道）**：

- H2 内存库：**进程退出数据即消失**，重启回到种子数据；不是持久化环境；
- 建表走 `db/demo/schema.sql`（H2 MySQL 模式），**不是** MySQL 生产 DDL；
- Flyway 在 demo 关闭；只验证「接口能通」，生产 DDL/迁移必须用 `local` profile 验；
- 连接串 `jdbc:h2:mem:...;MODE=MySQL` 意味着：MySQL 专有语法（`ENGINE=InnoDB`、
  某些窗口函数/JSON 函数）在 demo 里不一定能跑，先以 `local` 为准。

---

## 4. local profile（MySQL 8 + Flyway）

```powershell
# 1) 起 MySQL（docker-compose.yml 已备好；Redis 默认不启动）
docker compose up -d

# 2) 设环境变量（见 .env.example）
$env:SPRING_PROFILES_ACTIVE = "local"
$env:DB_HOST = "127.0.0.1"; $env:DB_PORT = "3306"; $env:DB_NAME = "my_app"
$env:DB_USER = "root"; $env:DB_PASSWORD = "root"

# 3) 启动（Flyway 自动执行 db/migration/V1__demo.sql；已有表时 baseline-on-migrate）
java -jar my-app-starter/target/my-app-starter-0.1.0.jar
```

验收：`/actuator/health` 为 `UP`（含 db 组件）；数据库里出现 `demo` 表与 `flyway_schema_history`；
登录/分页/创建/逻辑删除与 demo 行为一致（`deleted` 写本行 id 墓碑）。

生产环境同样的 profile 思路：连接信息、`JWT_SECRET`、demo 账号全部外置到环境变量/配置中心/K8s Secret。

---

## 4.5 与 React 模板联调（可选，全栈场景）

与 `pc-react-architecture` 生成物联调时，**信封/分页/时间/端点路径已经对齐**（`BaseResult`、`{page,size}` 1 基且 ≤100、`yyyy-MM-dd HH:mm:ss`、`/api/v1/auth/login`、`/api/v1/auth/me`、`/api/v1/demos*`），但默认示例域与认证细节不同，需要按清单改 4 处（详见 React 包 `RUNBOOK.md §2.1`，本包从后端视角列出）：

| # | 差异 | 本模板现状 | 对接动作 |
|---|---|---|---|
| 1 | `/auth/me` 返回字段 | `LoginResponse.UserInfo{userId, username, authorities}` | 前端适配 `{id,name,roles,perms}`，或改本模板 DTO 为前端期望结构（二选一，**以契约文档为准**） |
| 2 | 续期 / 登出 | 模板只发 30 分钟 accessToken，**未实现** `/auth/refresh`、`/auth/logout` | 全栈要"刷新不掉线"就必须补：refreshToken 走 HttpOnly Cookie + 轮换 + 黑名单/版本号（见 `references/auth-and-security.md §3`） |
| 3 | 权限码 | 接口用 `demo:view / demo:create / demo:delete`（JWT `authorities`） | 前端 `permissions.ts` 改成同一组码；或本模板改 `AuthService`/Controller 的权限码 |
| 4 | 示例域字段 | `DemoVO{id,name,description,status(0/1),createTime,updateTime}` | 前端 `types.ts`/列表/表单按此后端字段映射；或把前端 `example` 域改名 `demo` |

最小验证顺序（先后端后前端）：

```powershell
# 1) 起后端（demo profile，H2，零外部依赖）
java -jar my-service-starter/target/my-service-starter-0.1.0.jar
# 2) 确认接口（未带 token = code 401，登录后 = code 200）
curl.exe http://127.0.0.1:8088/actuator/health
# 3) 前端：.env.development 置 VITE_USE_MOCK=false → pnpm dev
# 4) 登录后若列表 401/字段 undefined，按上表 1/3/4 适配；续期按 2 补后端
```

> 两个模板的 demo 域只是"演示四态/分页/权限/契约"的载体，**不是同一张表**；接真实业务时以你们的表结构和权限码为准，把两边示例域替换掉。

---

## 5. 门禁验收（交付前必跑）

```bash
node scripts/gates/check_all.mjs     # 结构 + SQL 门禁（秒级，应全绿）
node scripts/gates/selftest.mjs      # 门禁自证：每条门禁都能被"写坏"弄红（应全绿）
```

- `check_all.mjs` 会真实执行 Node 层门禁，并打印 Maven 层命令（编译/单测/架构/依赖树/烟测）；
- `selftest.mjs` 给每条门禁造「干净 + 违规」两组夹具：干净必须绿、违规必须红、空目录必须非 0；
- 这两条都绿，才能说明门禁不是摆设。

### 验收清单（逐项打勾，别"感觉跑通了"）

- [ ] `doctor.mjs` 必需项全绿
- [ ] scaffold `--dry` 有清单；真生成文件数 = 57
- [ ] `mvnw -B -DskipTests package` BUILD SUCCESS
- [ ] `mvnw -B test` 全绿（含 `ApplicationBootTest`、`ArchitectureTest`）
- [ ] 启动后 `/actuator/health` = UP
- [ ] 登录拿到 token；带 token 分页返回 `code=200` + `PageResult{records,total,page,size}`
- [ ] 未登录访问受保护接口 → HTTP 200 + `code=401`
- [ ] 参数校验失败 → `code=2002`
- [ ] `node scripts/gates/check_all.mjs` 绿
- [ ] `node scripts/gates/selftest.mjs` 绿
- [ ] 再 scaffold 一次到另一目录：默认不覆盖/幂等（第二次全部"跳过"）

---

## 6. 常见故障

| 现象 | 原因 | 处理 |
|---|---|---|
| `mvnw` 卡在 `Downloading ... apache-maven-3.9.9-bin.zip` | 默认 distributionUrl 指向 Maven 中央仓库，海外/内网慢 | 改 `.mvn/wrapper/maven-wrapper.properties` 的 `distributionUrl` 为镜像：`https://maven.aliyun.com/repository/public/org/apache/maven/apache-maven/3.9.9/apache-maven-3.9.9-bin.zip`（已实测可达）；或 `set MAVEN_WRAPPER_DISTRIBUTION_URL=<镜像>` 后重跑 |
| 依赖下载慢/超时 | 中央仓库网络 | 父 POM 已配 aliyun `<repositories>`；国内一般无需改。仍慢可用 `~/.m2/settings.xml` 的 `<mirror>` 指向 aliyun；海外可删父 POM 里 aliyun 两段，改走 Central |
| `Could not resolve ... mybatis-flex` | 镜像缺包/拼写 | 确认父 POM `<dependencyManagement>` 里 `mybatis-flex-spring-boot3-starter` 版本为 1.11.6；清理 `~/.m2/repository/com/mybatis-flex` 后重试 |
| `Port 8088 was already in use` | 端口被占 | 启动加 `--server.port=8090`，或改 `application.yml` 的 `server.port` |
| 启动报 `Flyway ... Unsupported Database: H2` / demo 起不来 | 在 demo profile 误开了 Flyway | 确认默认 profile=demo，`application-demo.yml` 里 `spring.flyway.enabled: false` |
| `local` 启动报 `Communications link failure` | MySQL 没起/端口/口令不对 | `docker compose ps` 看 MySQL 健康；核对 `.env.example` 与 `DB_*` 环境变量 |
| 时间差 8 小时 | 连接串缺时区 / 容器时区 | 连接串带 `serverTimezone=Asia/Shanghai`；docker-compose 已设 `TZ=Asia/Shanghai`；Jackson 全局 `time-zone: Asia/Shanghai` |
| 启动报 `Property 'sqlSessionFactory' or 'sqlSessionTemplate' are required` | 没有 `DataSource`：MyBatis-Flex starter 把 HikariCP 标成 optional，缺 `spring-boot-starter-jdbc` 就不会创建连接池 | 确认 starter 模块有 `spring-boot-starter-jdbc`（骨架已带）；并确认 `spring.datasource.*` 在当前激活的 profile 里 |
| 端口 8088 被占用 | 机器上已有其他服务 | 换端口启动：`java -jar ... --server.port=18088`；或停掉占用进程 |
| 登录 401 但账号密码对 | `JWT_SECRET` 太短（HS256 要求 ≥32 字节）或前后端 token 不一致 | 检查 `security.secret` 长度；确认请求头 `Authorization: Bearer <token>` |
| `mvnw test` 0 个测试 | surefire 版本过低（<3） | 父 POM 固定 `maven-surefire-plugin` 3.x（骨架默认 3.5.4） |
| Windows 双击/直接执行 `mvnw` 失败 | 应执行 `mvnw.cmd` | PowerShell 用 `.\mvnw.cmd`；Git Bash/WSL 用 `./mvnw` |
| `'node' 不是内部或外部命令` | 没装 Node 或未加 PATH | 装 Node ≥20；或让同事在别的机器生成工程（构建运行不需要 Node） |
| `java: 错误: 无效的目标发行版: 17` | JDK 版本过低 | 换 JDK 17/21 并核对 `JAVA_HOME` |
| 内网/代理环境 | 依赖不可达 | 配 `~/.m2/settings.xml` 的 proxy/mirror；或拷同事的 `~/.m2/repository` 离线构建 |

---

## 7. 附录

### 7.1 Wrapper 的行为与「无网络」边界

- `mvnw` 是**脚本 + properties**（wrapper 3.3.4 的 `only-script` 类型），首次运行下载 Maven 发行包；
- 之后 `~/.m2/wrapper/dists/apache-maven-3.9.9-bin/...` 复用，不再下载；
- 完全离线：把 `~/.m2/wrapper/dists` 与 `~/.m2/repository` 一起拷过去即可（构建不联网）。

### 7.2 从仓库/同事拿到的工程怎么验

```bash
node scripts/gates/check_all.mjs
./mvnw -B test
```

不要跳过测试直接 `spring-boot:run` —— 架构与契约测试就在 `test` 阶段。

### 7.3 相关文档

- 工程内 `README.md`：5 分钟启动 / 接口 / 配置 / 规则对齐
- 技能 `DEPENDENCIES.md`：每个依赖的坐标、版本、用途、移除影响、可选依赖接入
- 技能 `PROMPT.md`：可整段粘给 AI 的开工指令卡
