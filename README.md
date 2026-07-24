# 芯师爷 AI 编辑部（安全上传版）

这是一个基于 Next.js、TypeScript、Prisma 和 SQLite 的 AI 文章生产工作台，包含素材导入、选题研究、写作、事实检查、修改记录及文章版本管理等功能。

本目录用于安全上传 GitHub，已经移除：

- API 密钥和本地模型配置
- 本地数据库、文章记录和生成摘要
- 客户资料、知识库正文和未发布素材
- 编译缓存、依赖目录和系统文件
- 内网穿透、本机启动服务及个人路径配置

## 本地运行

需要 Node.js 20 或更高版本。

```bash
npm install
cp .env.example .env.local
```

编辑 `.env.local`，填写自己的模型 API 配置，然后执行：

```bash
npm run db:generate
npm run db:migrate
npm run dev
```

浏览器打开 <http://localhost:3000>。

## 常用命令

```bash
npm run dev
npm run build
npm run lint
npm run db:generate
npm run db:migrate
npm run db:studio
```

## 数据与隐私

运行时产生的 SQLite 数据库、文章素材、生成内容和本地配置不会被 Git 跟踪。上传前请运行：

```bash
git status --short
```

确认列表中没有 `.env.local`、数据库、客户资料、知识库正文或未发布文章。

如果凭据曾经被提交到 Git 历史，即使后来删除文件，也应立即轮换相关密钥，并清理仓库历史。

## 知识库

程序可选读取项目根目录下的 `knowledge-vault/`。该目录默认被忽略，请只在本地放置授权使用的知识资料，不要提交客户内容或内部资料。
