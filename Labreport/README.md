````Markdown
# 实验报告批改系统

## 项目简介

本项目是一个基于 Node.js + Express + EJS 的实验报告批改系统，主要功能包括：

- 学生上传 Word 格式实验报告
- AI 智能批改（使用 DeepSeek API）
- 成绩统计与分析
- 管理员批量操作
- 实验管理

系统支持学生查看个人成绩统计，包括整体统计和按实验分组的统计数据，帮助学生了解自己的学习情况。

## 安装步骤

1. **克隆项目**
   ```bash
   git clone <项目地址>
   cd Labreport
   ```

2. **安装依赖**
   ```bash
   npm install
   ```

## 运行方法

1. **启动服务器**
   ```bash
   npm start
   ```

2. **开发模式运行**（自动重启）
   ```bash
   npm run dev
   ```

3. **访问系统**
   打开浏览器，访问 http://localhost:3000

## 项目配置

### 1. API 配置

在 `config.js` 文件中配置 DeepSeek API 密钥：

```javascript
// config.js
module.exports = {
  deepseek: {
    apiKey: 'your-deepseek-api-key', // 替换为真实的 DeepSeek API 密钥
    baseUrl: 'https://api.deepseek.com/v1/chat/completions'
  }
};
```

### 2. 数据库配置

系统使用 SQLite 数据库，数据库文件位于 `db/` 目录：
- `grades.db` - 存储成绩数据
- `labreport.db` - 存储实验报告数据

首次运行时会自动创建数据库表结构和默认管理员账号。

### 3. 环境变量

系统会自动设置以下环境变量以确保 UTF-8 编码：
- `LANG=zh_CN.UTF-8`
- `LC_ALL=zh_CN.UTF-8`

## 系统功能

### 学生功能
1. **上传报告** - 上传 Word 格式实验报告进行批改
2. **查询成绩** - 查询历史成绩记录
3. **成绩统计** - 查看整体统计和按实验分组的统计数据

### 管理员功能
1. **用户管理** - 批量导入学生信息
2. **实验管理** - 添加、编辑、删除实验
3. **批量批改** - 批量批改实验报告
4. **成绩导出** - 导出成绩统计数据

## 默认账号

### 管理员账号
- 学号：admin
- 密码：admin123

### 学生账号
系统支持通过 Excel 文件批量导入学生账号，或在数据库中直接添加。

## 注意事项

1. **文件格式**
   - 仅支持 `.docx` 格式的 Word 文档
   - 批量导入用户支持 Excel 文件

2. **API 密钥**
   - 必须配置有效的 DeepSeek API 密钥才能使用 AI 批改功能
   - API 密钥可以在 https://platform.deepseek.com/ 获取

3. **端口占用**
   - 系统默认使用 3000 端口
   - 如果端口被占用，需要先终止占用端口的进程

4. **编码设置**
   - 系统已配置为全站 UTF-8 编码
   - 确保所有文件都以 UTF-8 编码保存

5. **上传文件大小**
   - 默认最大文件大小限制为 50MB
   - 可在 `server.js` 中修改 `body-parser` 配置

## 技术栈

- **后端**：Node.js, Express, SQLite
- **前端**：EJS, HTML, CSS, JavaScript
- **文件处理**：Mammoth (Word), XLSX (Excel), JSZip (ZIP)
- **AI 集成**：DeepSeek API

## 项目结构

```
Labreport/
├── db/                 # 数据库相关文件
├── temp/               # 临时文件目录
├── uploads/            # 上传文件目录
├── utils/              # 工具类文件
├── views/              # EJS模板文件
├── config.js           # 项目配置文件
├── package.json        # 项目依赖配置
├── package-lock.json   # 依赖版本锁定文件
└── server.js           # 服务器主文件
```

## 故障排除

1. **端口被占用**
   ```bash
   # 查找占用端口的进程
   netstat -ano | findstr :3000
   # 终止进程
   taskkill /PID <进程ID> /F
   ```

2. **API 调用失败**
   - 检查 API 密钥是否正确
   - 检查网络连接
   - 检查 API 调用频率限制

3. **文件上传失败**
   - 确保文件格式为 `.docx`
   - 确保文件大小不超过限制
   - 检查上传目录权限

4. **数据库错误**
   - 检查数据库文件权限
   - 确保 SQLite 安装正确

## 联系信息

如有问题或建议，请联系项目维护人员。
````

