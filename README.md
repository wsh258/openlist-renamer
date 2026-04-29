# OpenList Media Renamer

OpenList Media Renamer 是一个用于 OpenList 影视文件自动识别和重命名的 Web 应用。项目包含后端 API、前端管理界面和本地 SQLite 数据库，支持 Docker 部署和 Windows 本地部署。

## 功能概览

- 扫描 OpenList 目录中的影视文件
- 解析电影、剧集、季集、集数等媒体信息
- 可接入 TMDB Token 提升识别结果
- 可接入 OpenAI 兼容接口辅助生成重命名结果
- Web 页面完成初始化、配置、任务创建和任务查看
- 本地 SQLite 保存配置、任务和运行数据

## 部署前准备

你需要先准备：

- OpenList 服务地址
- OpenList Token
- 可选：TMDB Access Token
- 可选：OpenAI 兼容接口的 Base URL、API Key、模型名

首次打开网页会进入初始化页面，需要在页面里设置管理员账号、OpenList 地址和 Token。

## Docker 部署

### 要求

- Docker
- Docker Compose

### 启动

在项目根目录执行：

```bash
docker compose up --build -d
```

启动后访问：

```text
http://localhost:8088
```

如果部署在服务器上，把 `localhost` 替换为服务器 IP 或域名。

### 查看状态

```bash
docker compose ps
```

### 查看日志

```bash
docker compose logs -f openlist-renamer
```

### 停止服务

```bash
docker compose down
```

### Docker 数据目录

Docker Compose 默认挂载：

```text
./data -> /app/data
./logs -> /app/logs
```

重要文件会保存在本机项目目录的 `data/` 下：

```text
data/app.db
data/jwt.secret
data/app.secret
```

不要删除 `data/app.secret`。它用于解密数据库里保存的 OpenList、TMDB、AI Key 等敏感配置；删除后，旧数据里的加密配置将无法解密。

### Docker 环境变量

默认环境变量写在 `docker-compose.yml` 中：

```yaml
DATABASE_URL: "file:/app/data/app.db"
COOKIE_SECURE: "false"
TMDB_ACCESS_TOKEN: ""
AI_BASE_URL: "https://api.openai.com/v1"
AI_API_KEY: ""
AI_MODEL: "gpt-4.1-mini"
```

一般情况下可以先保持默认值，在初始化页面或设置页面里配置 Token。公网 HTTPS 反向代理部署时，可以按实际情况把 Cookie 安全相关配置改为更严格的设置。

## Windows 本地部署

### 要求

- Windows 10/11
- Node.js 22 或更高版本
- npm
- PowerShell

### 安装和构建

首次部署在项目根目录执行：

```powershell
npm run setup:windows
```

这个命令会完成：

- 安装依赖
- 生成 Prisma Client
- 构建后端和前端
- 创建 `data/` 和 `logs/` 目录

### 启动

```powershell
npm run start:windows
```

启动后访问：

```text
http://localhost:8088
```

### Windows 数据目录

Windows 本地部署的数据保存在项目根目录：

```text
data/app.db
data/jwt.secret
data/app.secret
logs/
```

同样不要删除 `data/app.secret`，否则数据库中已经加密保存的密钥配置将无法解密。

### 修改端口

默认端口是 `8088`。如果需要临时改端口，可以在 PowerShell 中设置环境变量后启动：

```powershell
$env:PORT="8090"
npm run start:windows
```

然后访问：

```text
http://localhost:8090
```

## 开发模式

开发环境启动：

```powershell
npm install
npm --workspace backend run prisma:generate
npm run dev
```

开发地址：

```text
后端 API: http://localhost:3000/api
前端页面: http://localhost:5173
```

## 常用命令

```powershell
npm test
npm run build
npm run lint
```

## 备份和升级

升级代码前建议先备份：

```text
data/app.db
data/jwt.secret
data/app.secret
```

Docker 部署升级：

```bash
git pull
docker compose up --build -d
```

Windows 部署升级：

```powershell
git pull
npm run setup:windows
npm run start:windows
```

## 不应提交到 Git 的文件

仓库已经通过 `.gitignore` 排除以下内容：

```text
node_modules/
data/
logs/
.env
*.db
*.db-journal
*.db-wal
*.db-shm
frontend/dist/
backend/dist/
*.tsbuildinfo
coverage/
```

发布源码时只需要提交代码、配置模板、Docker 文件、脚本、迁移文件和文档，不要提交本地数据库、日志、依赖目录或真实密钥。

## 许可证

本项目基于 MIT License 开源。
