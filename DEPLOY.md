# 🚀 trading-AGENT 一键部署与环境配置指南

本项目支持 **Windows 一键脚本**、**Linux/macOS 脚本** 以及 **Docker / Docker Compose 容器化部署**。系统内置**【零 Key 多因子量化规则引擎】**，即使未配置大模型 API 密钥也可 100% 顺畅启动并执行完整量化投研。

---

## 🔒 个人数据安全特别提示（必读）

> [!IMPORTANT]
> **在将本项目推送到 GitHub 公开仓库之前，请务必注意：**
> 1. **严禁提交 `.env` 文件**：`.env` 文件中包含您的个人大模型 API Key（如阿里云 DashScope、DeepSeek、OpenAI Key 等）。
> 2. **本仓库已预置完善的 `.gitignore`**：已自动忽略 `.env`、`backend/.env`、`backend/data/*.json`、`*.log` 以及虚拟环境。
> 3. **配置文件迁移**：请使用项目根目录提供的 `.env.example` 作为公共模板，在部署机器上复制为 `.env` 并填写私有密钥。

---

## 🛠️ 环境依赖要求

- **操作系统**: Windows 10/11, macOS, Linux (Ubuntu 20.04+, CentOS 7+, Debian 11+)
- **Python 环境**: Python **3.10** ~ **3.12**（推荐使用 3.11 或 3.12）
- **内存要求**: 推荐 4GB 以上空闲内存
- **网络环境**: 能够正常访问国内主流金融数据源（A股行情源免配置直接联网拉取）

---

## 方式一：Windows 一键快速启动（最简推荐）

### 1. 克隆代码库
```bash
git clone https://github.com/your-username/trading-AGENT.git
cd trading-AGENT
```

### 2. 准备 Python 虚拟环境与依赖
打开 PowerShell 或 CMD：
```powershell
# 创建虚拟环境
python -m venv .venv

# 激活虚拟环境
.venv\Scripts\activate

# 安装项目依赖
pip install -r requirements.txt
```

### 3. 配置密钥（可选，免 Key 亦可直接运行）
复制环境模板并填入您的 Key（如无 Key 可直接跳过此步）：
```powershell
copy .env.example .env
```

### 4. 一键启动
直接双击运行项目根目录下的 **`start.bat`**（或在终端运行 `python start.py`）：
```powershell
.\start.bat
```
- 服务启动后，浏览器将自动打开：`http://localhost:8000`
- 即可体验全套 AI 量化选股、多空对抗辩论、实时盯盘与影子模拟盘！

---

## 方式二：Linux / macOS 终端一键部署

### 1. 克隆并进入目录
```bash
git clone https://github.com/your-username/trading-AGENT.git
cd trading-AGENT
```

### 2. 创建虚拟环境并安装依赖
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

### 3. 赋予执行权限并一键启动
```bash
chmod +x start.sh
./start.sh
```
或者使用后台守护进程运行：
```bash
nohup python3 start.py > logs/app.log 2>&1 &
```
访问地址：`http://your-server-ip:8000`

---

## 方式三：Docker / Docker Compose 全栈容器化部署 (推荐生产与服务器部署)

### 1. Docker 环境依赖要求
- **Docker Engine**: 20.10.0 及以上
- **Docker Compose**: v2.0.0 及以上
- **安装指引**：
  - **Windows / macOS**：直接安装并运行 [Docker Desktop](https://www.docker.com/products/docker-desktop/) 即可；
  - **Linux (Ubuntu / Debian / CentOS)**：安装官方 Docker：
    ```bash
    curl -fsSL https://get.docker.com | bash -s docker
    sudo systemctl enable --now docker
    ```

### 2. 全栈一键拉起 (trading-AGENT + MySQL 8.0 自动互联)
项目预置的 `docker-compose.yml` 会自动编排 **MySQL 8.0 高性能缓存容器** 与 **trading-AGENT 应用主容器**，并设置了健康检查依赖：

```bash
# 启动并在后台运行全栈服务 (自动拉取镜像并编译)
docker-compose up -d --build
```
- 服务启动后，自动暴露：
  - 前端与 API 服务：`http://localhost:8000`
  - MySQL 8.0 数据库端口：`localhost:3306` (默认用户名 `root`，密码 `123456`)

### 3. 常用维护指令
```bash
# 检查运行状态
docker-compose ps

# 实时查看全栈或特定容器日志
docker-compose logs -f
docker-compose logs -f trading-agent
docker-compose logs -f mysql

# 停止全栈服务 (保留数据库数据卷)
docker-compose down

# 重启全栈服务
docker-compose restart
```

---

## 🗄️ 数据库配置说明 (Database Configuration)

系统采用**双引擎自适应存储设计**，支持以下两种模式：

### 模式 A：轻量零配置模式 (默认 · 免装数据库 · 即开即用)
- **适用场景**：个人开发者、快速试用、轻量学习与演示；
- **无需安装任何数据库软件**（如 MySQL）；
- 系统自动使用**高速内存缓存 + 本地 JSON 文件持久化**（数据存放在 `backend/data/` 目录），自动创建并管理，开箱即用。

### 模式 B：生产级 MySQL 8.0/9.x 高速持久化模式 (可选 · 推荐生产部署)
- **适用场景**：长期运行、需要缓存股票自上市(IPO)至今的全量历史 K 线、分时数据与多账户模拟交易记录；
- **自动化建库建表**：系统内置 `stock_db.py` 自动化引导程序。启动服务时，系统会自动检测并执行 `CREATE DATABASE IF NOT EXISTS trading_agent` 以及自动初始化所有数据表结构，**无需手动导入任何 SQL 脚本**；

#### 选项 1：使用 Docker 独立启动 MySQL 8.0（配合本地 Python 启动）
如果您在本地开发，想使用 Docker 快速拉起一个独立的 MySQL 数据库，只需在终端运行一条命令：
```bash
docker run -d \
  --name trading-agent-mysql \
  -p 3306:3306 \
  -e MYSQL_ROOT_PASSWORD=123456 \
  -e MYSQL_DATABASE=trading_agent \
  -v trading_mysql_data:/var/lib/mysql \
  --restart unless-stopped \
  mysql:8.0 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
```

#### 选项 2：配置已有 MySQL
在 `.env` 中配置您的 MySQL 连接参数即可：
```ini
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=trading_agent
```

---

## 💻 本地离线模型部署 (Ollama 100% 免费 · 免Key)

如果您希望完全离线运行且不消耗任何云端 API 额度，可以配合本地 Ollama 模型使用：

1. 下载并安装 [Ollama](https://ollama.com/)；
2. 拉取推荐模型（如阿里开源 Qwen 2.5 或 DeepSeek R1）：
   ```bash
   ollama run qwen2.5:7b
   # 或
   ollama run deepseek-r1:8b
   ```
3. 打开 trading-AGENT 页面，点击左下角 **【API 密钥设置】**；
4. 提供商选择 **💻 Ollama 本地模型**，接口端点保持 `http://localhost:11434/v1`，点击 **【保存并热生效】** 即可！

---

## ⚙️ 常见问题与排错 (FAQ)

### Q1: 启动时提示端口 8000 被占用怎么办？
在 `start.py` 或启动命令行中指定自定义端口：
```powershell
python -m uvicorn backend.app:app --host 0.0.0.0 --port 8080
```

### Q2: 为什么不配置任何 API Key 也可以正常投研？
系统搭载了高可用**【内置多因子量化规则引擎 (MockQuantLLM)】**，能基于真实抓取的五档行情盘口、MACD/KDJ 技术指标、估值分位及 T+0/T+1 规则自动生成完整的 6 节点投研研报与风控策略，保障在断网或无 Key 状态下系统 100% 稳健可用。

### Q3: 如何在前端动态切换不同大模型？
- **配置密钥与厂商**：点击左下角 **【API 密钥设置】**，支持 8 大提供商（通义千问、DeepSeek、OpenAI、智谱、Kimi、百度千帆、Ollama 等）；
- **快速切换模型**：在顶部右上角下拉框中，直接秒切当前厂商下的不同模型（如 `qwen-max` ⇄ `qwen-plus` ⇄ `qwen-turbo`）。
