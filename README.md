<div align="center">

# 📈 trading-AGENT: 机构级多智能体协同 AI 量化投研与实时盯盘系统

<p align="center">
  <strong>基于 LangGraph 多智能体对抗推演 · Vibe Alpha 量化因子引擎 · 动态 T+0/T+1 规则适配 · 影子模拟交易联动</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.10%20%7C%203.11%20%7C%203.12-blue?logo=python" alt="Python Version">
  <img src="https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi" alt="FastAPI">
  <img src="https://img.shields.io/badge/LangGraph-0.2+-blueviolet?logo=langchain" alt="LangGraph">
  <img src="https://img.shields.io/badge/LLMs-DeepSeek%20%7C%20Qwen%20%7C%20OpenAI%20%7C%20Ollama-orange" alt="LLMs">
  <img src="https://img.shields.io/badge/MCP-FastMCP%202.0-cyan" alt="FastMCP">
  <img src="https://img.shields.io/badge/License-MIT-green" alt="License">
</p>

</div>

---

## 🌟 项目核心亮点

### 1. 🤖 LangGraph 6 节点多智能体对抗研判架构
系统摒弃了传统单提示词盲目输出的方式，构建了多专家对抗辩论工作流：
- **数据采集专家 (Data Fetcher)**：秒级获取个股五档盘口、实时资金流、龙虎榜与动态交易交收规则；
- **三维分析矩阵 (Fundamental / Technical / Sentiment)**：基本面估值分位、技术形态金叉/量价突破、市场舆情情绪分析；
- **多空对抗辩论 (Bull vs. Bear Debate)**：多方分析师全力论证做多逻辑，空方分析师严苛挑刺与寻找下行黑天鹅；
- **首席风控官 (CRO)**：拥有**一票否决权**与仓位硬性风控约束，结合 T+0/T+1 机制动态裁决；
- **投资总监 (CIO)**：汇总全链路多智能体逻辑，输出机构级结构化深度投研报告与实操交易计划。

### 2. 🛡️ 零 API Key 多因子量化规则降级引擎 (Zero-Key High Availability)
- **免 Key 顺畅可用**：未配置任何大模型 API Key 时，系统**自动无缝降级为内置多因子量化规则引擎 (MockQuantLLM)**；
- 基于真实实时行情指标（MACD/KDJ/均线动量、PE/PB 估值、T+0/T+1 规则）生成完整多智能体研报，**100% 不报错崩溃**；
- 意图解析器搭载**纯正则与名称快速通道**，输入代码（如 `600519`）或名称（如 `贵州茅台`）**0ms 瞬间调取全景行情**。

### 3. 🌐 多元化大模型厂商生态 (8 大主流厂商 + 本地免Key模型)
系统内置预设并支持前端热切换以下大模型提供商：
- 🇨🇳 **通义千问 (阿里云百炼 / Qwen)**: `qwen-max`, `qwen-plus`, `qwen-turbo`, `qwen2.5-72b`
- ⚡ **DeepSeek (深度求索)**: `deepseek-chat` (V3 极速版), `deepseek-reasoner` (R1 深度思考模型)
- 🌐 **OpenAI**: `gpt-4o`, `gpt-4o-mini`, `gpt-4-turbo`, `o1-mini`
- 🇨🇳 **智谱 AI (GLM-4)**、🌙 **月之暗面 (Kimi)**、🇨🇳 **百度千帆 (文心 ERNIE)**
- 💻 **Ollama 本地离线模型**: `qwen2.5:7b`, `deepseek-r1:8b`, `llama3.1:8b`（**100% 离线免费、免 API Key**）
- 🛠️ **自定义 OpenAI-Compatible 端点**（支持私有化部署模型）。

### 4. ⚖️ 动态感知个股 T+0 / T+1 交易交收制度
- 智能识别普通 A 股（T+1）、可转债（T+0 / 免印花税）、跨境及商品 ETF（T+0）；
- CRO 风控官动态适配日内平仓策略与隔夜跳空防范；
- 实时盯盘哨兵精准识别“今日买入锁定持仓”，拦截违规日内卖出并给出隔夜利润保护指引。

### 5. 💼 模拟交易 5 维全域实时联动
- 模拟买入/卖出下单后，**资产面板、持仓列表、分时 K 线 B/S 买卖点标记、买卖点复盘仪表盘、成交流水**秒级全局联动刷新；
- 支持 `1/4仓`、`半仓`、`全仓` 与整手数（100股整数倍）瞬时内存极速测算。

### 6. 📊 Vibe-Trading 量化因子大盘与 60日策略回测
- 纯原生 Canvas 引擎自研的高性能分时图、K 线均线系统、MACD/KDJ 技术副图与**筹码分布峰 (CYQ)**；
- 自动运行 60 日动量、均线金叉、多因子突破策略回测，直观展现收益曲线与最大回撤。

---

## 🏛️ 系统完整分层设计架构图 (System Architecture)

```mermaid
graph TB
    subgraph UI_Layer["🎨 表现层 (Presentation & Visuals)"]
        UI1["投研对话流工作区 (Chat Workspace)"]
        UI2["Vibe-Trading 量化因子大盘"]
        UI3["原生 Canvas 分时/K线/CYQ筹码峰引擎"]
        UI4["AI 实时盯盘哨兵面板 (Sentinel UI)"]
        UI5["影子模拟交易账户 (Paper Trading Modal)"]
    end

    subgraph API_Layer["🌐 接口与网关协议层 (API & Protocol Gateway)"]
        API1["FastAPI 异步核心路由 (/api/*)"]
        API2["SSE 实时流式事件推送 (/api/chat/stream)"]
        API3["FastMCP 2.0 协议标准服务端点 (FastMCP)"]
        API4["动态热配置与连通性测速网关 (/api/config/*)"]
    end

    subgraph Agent_Layer["🤖 多智能体核心编排层 (Multi-Agent Orchestration)"]
        G_State["AgentState 全局强类型状态总线"]
        G_Graph["LangGraph 状态机图引擎 (StateGraph)"]
        G_Check["线程状态检查点与持久化记忆 (MemorySaver)"]
    end

    subgraph Engine_Layer["⚙️ 双核心模型与量化引擎 (Dual AI & Quant Engines)"]
        direction TB
        subgraph LLM_Gateway["多元大模型生态网关"]
            M1["DeepSeek V3 / R1"]
            M2["通义千问 Qwen-Max"]
            M3["OpenAI GPT-4o"]
            M4["Ollama 本地离线免Key"]
        end
        subgraph Fallback_Engine["零 Key 高可用保障"]
            MockLLM["内置多因子量化规则引擎 (MockQuantLLM)"]
            SafeWrap["智能容错包装器 (SafeLLMWrapper)"]
        end
        subgraph Quant_Engine["量化策略引擎"]
            Vibe["Vibe Alpha 因子雷达"]
            CYQ_Calc["筹码分布峰获利盘核算"]
            Backtest["60日策略回测引擎"]
        end
    end

    subgraph Data_Layer["💾 金融数据与基础设施层 (Data & Infrastructure)"]
        D1["AkShare 全息实时行情接口"]
        D2["雪球五档盘口与核心财务指标"]
        D3["东方财富资金流向与龙虎榜"]
        D4["本地 JSON 持久化存储 (Data Store)"]
    end

    UI_Layer <--> API_Layer
    API_Layer <--> Agent_Layer
    Agent_Layer <--> Engine_Layer
    Engine_Layer <--> Data_Layer
```

---

## 🧩 LangGraph 多智能体对抗协同拓扑图 (Multi-Agent StateGraph)

```mermaid
graph TD
    StartNode([用户发起股票投研需求]) --> IntentNode["🎯 意图解析器 (0ms正则快速通道 / 语义抽取)"]
    IntentNode --> FetcherNode["📡 数据采集专家 (Data Fetcher)\n• 抓取实时五档盘口与核心财务\n• 动态注入个股 T+0 / T+1 交易交收规则"]

    subgraph Matrix["三维独立专家分析矩阵 (Parallel Analysis Matrix)"]
        TechNode["📈 技术面分析师 (Technical Analyst)\n• K线多头形态 / 均线系统\n• MACD / KDJ / RSI / BOLL 指标"]
        FundNode["🏢 基本面分析师 (Fundamental Analyst)\n• PE/PB 估值分位 / ROE 盈利质量\n• 护城河与主营景气度"]
        SentNode["📰 舆情分析师 (Sentiment Analyst)\n• 全网情绪热度 / 资金净流向\n• 机构动向与突发舆情排查"]
    end

    FetcherNode --> TechNode
    FetcherNode --> FundNode
    FetcherNode --> SentNode

    subgraph Debate["⚔️ 投委会多空对抗辩论 (Bull vs. Bear Debate)"]
        BullNode["🐂 多方分析师 (Bull Case)\n• 全力发掘做多驱动与上涨催化剂\n• 不对称盈亏比论证"]
        BearNode["🐻 空方分析师 (Bear Case)\n• 严苛挑刺 / 套牢盘阻力审查\n• 系统性下行风险与黑天鹅预警"]
    end

    TechNode --> BullNode
    TechNode --> BearNode
    FundNode --> BullNode
    FundNode --> BearNode
    SentNode --> BullNode
    SentNode --> BearNode

    BullNode --> CRONode["🛡️ 首席风控官 (CRO)\n• 多空裁决与一票否决权\n• T+0 / T+1 动态止损线划定\n• 严格单笔仓位硬性上限 (10%~20%)"]
    BearNode --> CRONode

    CRONode --> CIONode["👔 投资总监 (CIO)\n• 综合评级 (买入/观望/减仓)\n• 多空胜负手胜率剖析 (如 多68% vs 空32%)\n• 输出机构级完整 Markdown 研报与实操计划"]

    CIONode --> EndNode([投研成果流式输出至前端])

    CIONode -.->|自动触发| SentinelNode["🤖 AI 实时盯盘哨兵 (Sentinel)\n• 均线破位 / 移动止盈监控\n• T+1 锁定持仓隔夜保护"]
    CIONode -.->|联动推送| PaperNode["💼 影子模拟盘 5重全域实时联动\n• 资产更新 / K线BS标记 / 复盘榜"]
```

---

## ⚖️ 个股 T+0 / T+1 交易交收与风控决策流图

```mermaid
graph TD
    SymbolInput["输入证券代码/标的"] --> RuleCheck{"识别证券类型与交易交收规则"}
    
    RuleCheck -->|普通 A 股 60/00/30/688| T1_Flow["📌 适用 A 股 T+1 制度\n• 当日买入 ➔ 次日(T+1)方可卖出\n• 印花税 0.05% (仅卖出征收)\n• 涨跌幅限制 ±10% / ±20%"]
    RuleCheck -->|可转债 11/123/127/128| T0_Bond["⚡ 适用可转债 T+0 制度\n• 当日买入 ➔ 日内随时可卖出平仓\n• 免征印花税 (极低交易损耗)\n• 交易灵活性与回转机动性极高"]
    RuleCheck -->|跨境/商品ETF 513/159| T0_ETF["⚡ 适用跨境 ETF T+0 制度\n• 当日买入 ➔ 日内随时可做T回转\n• 免征印花税，无涨跌停限制"]

    T1_Flow --> CRO_T1["🛡️ CRO 风控策略: T+1 隔夜风控\n• 重点防范隔夜跳空与流动性冻结\n• 止损设为 -3.5% (次日开盘坚决执行)\n• 建议尾盘介入以降低当日波动暴露"]
    T0_Bond --> CRO_T0["🛡️ CRO 风控策略: T+0 敏捷回转\n• 盘中破位即刻平仓止损\n• 支持冲高分批做T锁定利润"]
    T0_ETF --> CRO_T0

    CRO_T1 --> SentinelCheck{"实时盯盘哨兵监测持仓"}
    CRO_T0 --> SentinelCheck

    SentinelCheck -->|T+1 标的且今日买入可用=0股| BlockSell["🚫 触发 T+1 锁定保护\n拦截违规日内卖出，提示挂单明日止盈"]
    SentinelCheck -->|T+0 标的或历史可用持仓>0| AllowSell["✅ 执行日内极速平仓/做T止盈"]
```

---

## 🔄 影子模拟交易 5 维全域实时联动时序图

```mermaid
sequenceDiagram
    autonumber
    actor User as 投资者 (User)
    participant UI as 前端工作区 (Trading UI)
    participant Engine as 模拟交易引擎 (PaperTrading Engine)
    participant Canvas as Canvas K线/分时图引擎
    participant Review as 买卖点复盘面板
    participant Broadcast as 全局事件总线 (EventBus)

    User->>UI: 点击【模拟买入 / 卖出】(选择 1/4仓/半仓/全仓)
    UI->>Engine: 提交订单 (Symbol, Shares, Price, Market)
    Engine->>Engine: 执行整手数撮合、扣减可用资金、更新持仓与成本
    
    par 5重全域毫秒级实时联动
        Engine-->>UI: ① 刷新顶部资产全景看板 (总资产/可用资金/盈亏)
        Engine-->>UI: ② 刷新持仓明细列表与实时市值
        Engine-->>Canvas: ③ 强制失效分时/K线买卖标记缓存，重绘 B/S 徽标
        Engine-->>Review: ④ 刷新交易复盘仪表盘与盈亏统计卡片
        Engine-->>Broadcast: ⑤ 写入成交流水日志并触发全局广播通知
    end

    UI-->>User: 弹出瞬时反馈 Toast: "模拟买入成功！"
```

---

## 🚀 快速启动指南

详细的多平台部署说明请参阅 [**DEPLOY.md (一键部署与数据安全指南)**](./DEPLOY.md)。

### 1. Windows 一键启动
```powershell
# 1. 克隆项目
git clone https://github.com/your-username/trading-AGENT.git
cd trading-AGENT

# 2. 安装依赖
pip install -r requirements.txt

# 3. 一键运行 (双击 start.bat 或运行终端命令)
.\start.bat
```
浏览器自动打开 `http://localhost:8000` 即可开始使用！

### 2. Linux / macOS 启动
```bash
git clone https://github.com/your-username/trading-AGENT.git
cd trading-AGENT
pip install -r requirements.txt
chmod +x start.sh
./start.sh
```

### 3. Docker 容器化部署
```bash
docker-compose up -d --build
```

---

## 🗄️ 数据库配置说明 (Database)

系统具备**双引擎自适应存储能力**：
1. **轻量免配模式 (默认 · 即开即用)**：无需安装 MySQL，系统自动使用**高速内存缓存 + 本地 JSON 结构化存储**（数据保存在 `backend/data/`），零门槛极速启动；
2. **生产级 MySQL 模式 (可选开启)**：配置 `.env` 中的 `MYSQL_HOST/USER/PASSWORD` 后，系统会在启动时**全自动建库建表 (CREATE TABLE IF NOT EXISTS)**，开启自上市 (IPO) 至今全量历史日K/周K/分时行情缓存与持仓高性能持久化。

---

## 🔒 个人数据与 API Key 安全防护

本项目已预置完善的 `.gitignore` 规则，**严禁将私有密钥与本地交易数据上传至公共代码仓库**：
- 敏感配置文件：`.env`、`backend/.env`、`backend/data/*.json` 均被默认忽略；
- 生产环境配置请参考根目录提供的 [`.env.example`](./.env.example) 模板进行安全配置。

---

## 📁 项目工程目录结构

```text
trading-AGENT/
├── backend/                              # 🐍 后端核心服务 (FastAPI + LangGraph + MCP)
│   ├── app.py                            # FastAPI 核心主服务入口与全量 RESTful API
│   ├── config.py                         # 系统全局环境与配置装载器
│   ├── requirements.txt                  # 后端专属依赖清单
│   ├── src/                              # 核心源码目录
│   │   ├── graph.py                      # LangGraph 6 节点多智能体状态图与推演流
│   │   ├── state.py                      # AgentState 全局强类型状态定义 (含交易规则)
│   │   ├── mcp_server.py                 # FastMCP 2.0 协议标准金融工具服务
│   │   ├── nodes/                        # 🧠 多专家智能体决策节点
│   │   │   ├── data_fetcher.py           # 数据采集节点 (行情/五档/资金流/T0-T1规则)
│   │   │   ├── technical_analyst.py      # 技术面分析师 (K线/均线/MACD/KDJ/BOLL)
│   │   │   ├── fundamental_analyst.py    # 基本面分析师 (PE/PB/ROE/护城河评估)
│   │   │   ├── sentiment_analyst.py      # 舆情分析师 (全网情绪热度/资金偏向)
│   │   │   ├── bull_analyst.py           # 多方分析师 (Bull Case 催化剂与盈亏比)
│   │   │   ├── bear_analyst.py           # 空方分析师 (Bear Case 风险挑刺与套牢盘)
│   │   │   ├── risk_manager.py           # 首席风控官 (CRO 多空裁决/一票否决/仓位上限)
│   │   │   └── portfolio_manager.py      # 投资总监 (CIO 最终研报与实操交易计划)
│   │   ├── schemas/                      # 📋 Pydantic 强类型数据校验模型
│   │   │   ├── intent.py                 # 意图识别强类型 Schema
│   │   │   ├── debate.py                 # 多空辩论与风控审查 Schema
│   │   │   ├── portfolio.py              # 投资组合与建议 Schema
│   │   │   └── sentinel.py               # 实时盯盘哨兵决策 Schema
│   │   ├── tools/                        # 🛠️ 金融量化工具与策略引擎
│   │   │   ├── akshare_tools.py          # AkShare 金融数据提取与因子计算
│   │   │   ├── sentinel_engine.py        # AI 实时盯盘哨兵与自动买卖点决策引擎
│   │   │   ├── paper_trading.py          # 影子模拟交易引擎 (5重实时全域联动)
│   │   │   ├── stock_card_data.py        # 专业行情走势卡片与五档盘口抓取
│   │   │   └── stock_db.py               # 股票代码与基础元数据映射
│   │   └── utils/                        # 🧰 核心通用工具与模型网关
│   │       ├── intent_parser.py          # 0ms 纯正则快速通道与语义意图解析器
│   │       └── llm_factory.py            # 多大模型工厂 (8大厂商 + 零Key降级引擎)
│   └── static/                           # 🌐 后端内置即开即用静态分发资产包
│       ├── app.js                        # 核心前端交互与多模型管理逻辑
│       ├── style.css                     # 现代化暗色/亮白响应式样式表
│       ├── index.html                    # 单页应用主入口
│       ├── js/paper_trading.js           # 模拟交易与资产看板驱动逻辑
│       └── css/paper_trading.css         # 模拟交易模态框与面板样式
│
├── frontend/                             # ⚡ 现代化 Vue 3 + Vite 前端工程源码
│   ├── src/                              # Vue 3 源码目录
│   │   ├── App.vue                       # 前端顶层根组件
│   │   ├── main.js                       # Vue 3 入口与 Pinia 状态装配
│   │   ├── api/                          # 前端 API 模块 (chat, stock, paper, sentinel, config)
│   │   ├── components/                   # UI 组件库 (投研流、因子大盘、走势图、模拟盘、设置)
│   │   └── stores/                       # Pinia 状态机 (chat, paperTrading, sentinel, watchlist)
│   ├── public/                           # 公共静态资源 (SVG 图标、favicon)
│   ├── package.json                      # 前端 Node 依赖配置
│   └── vite.config.js                    # Vite 高性能构建配置
│
├── .env.example                          # 🔒 环境变量配置模板 (脱敏安全模板)
├── .gitignore                            # 🛡️ Git 敏感数据与运行环境隔离清单
├── Dockerfile                            # 🐳 生产级 Docker 镜像构建清单
├── docker-compose.yml                    # 📦 Docker Compose 一键多容器编排
├── requirements.txt                      # 📦 全局 Python 依赖清单
├── start.bat                             # 🪟 Windows 一键极速启动脚本
├── start.ps1                             # 💻 Windows PowerShell 启动脚本
├── start.sh                              # 🐧 Linux / macOS 一键启动脚本
├── start.py                              # 🚀 跨平台端口自检与服务启动引导器
├── DEPLOY.md                             # 📖 跨平台部署与环境配置全景指南
├── LICENSE                               # 📜 MIT 开源许可证
└── README.md                             # 📑 项目全景说明与架构设计文档
```

---

## 📜 免责声明 (Disclaimer)

1. 本项目所提供的 AI 研报、多智能体分析、多因子评分及模拟交易策略仅供学术研究、量化技术交流与技术演示之用，**不构成任何实质性投资建议或操作指导**；
2. 股市有风险，入市需谨慎。使用者基于本项目生成的任何分析或建议所做出的实际投资决策，**风险自担**；
3. 本项目严禁用于任何非法证券活动或违反金融监管法规的场景。

---

## 📄 开源许可证 (License)

本项目采用 [MIT License](./LICENSE) 开源协议。
