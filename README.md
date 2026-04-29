# OpenList Media Renamer

OpenList 影视自动重命名系统。当前优先支持 Windows 本地部署，Docker 作为后续部署形态继续完善。

## Windows 本地部署

要求：

- Windows 10/11
- Node.js 22+
- npm

首次安装和构建：

```powershell
npm run setup:windows
```

启动：

```powershell
npm run start:windows
```

访问：

```text
http://localhost:8088
```

首次打开会进入初始化页面，在网页里设置：

- 管理员用户名和密码
- OpenList 地址和 Token
- TMDB Token，可选
- AI Base URL、AI Key、AI Model，可选

本地数据保存在：

```text
data/app.db
data/jwt.secret
data/app.secret
```

不要删除 `data/app.secret`，否则数据库里已加密保存的 OpenList/TMDB/AI Key 无法解密。

## 开发模式

```powershell
npm install
npm --workspace backend run prisma:generate
npm run dev
```

开发地址：

```text
后端 http://localhost:3000/api
前端 http://localhost:5173
```

## Docker

Docker 版本保留，但建议先用 Windows 本地部署确认业务功能稳定后再迁移。

```bash
docker compose up --build -d
```

访问：

```text
http://localhost:8088
```
