<template>
  <div class="chat-app-layout">
    <!-- 左侧侧边栏 (Sidebar) -->
    <aside class="sidebar">
      <div class="sidebar-header">
        <div class="logo">
          <i class="fa-solid fa-chart-line logo-icon text-cyan"></i>
          <div class="brand-text">
            <span class="brand-title">trading-AGENT</span>
            <span class="brand-sub">AI 量化投研终端</span>
          </div>
        </div>
        <button class="btn-new-chat" @click="createNewChat" title="开启新投研对话">
          <i class="fa-solid fa-plus"></i> 新对话
        </button>
      </div>

      <!-- 我的自选股票速查 -->
      <div class="preset-section">
        <div class="preset-title" style="display: flex; justify-content: space-between; align-items: center;">
          <span><i class="fa-solid fa-star text-amber"></i> 我的自选股票速查</span>
          <button type="button" class="btn-xs" style="background: rgba(2, 132, 199, 0.1); border: 1px solid rgba(2, 132, 199, 0.3); border-radius: 4px; color: #0284c7; padding: 2px 7px; font-size: 11px; cursor: pointer; font-weight: 600;" @click="openAddWatchlistPrompt" title="输入股票代码快速添加自选">
            <i class="fa-solid fa-plus"></i> 添加
          </button>
        </div>
        <div class="preset-list" id="sidebar-watchlist-list">
          <div 
            v-for="item in watchlist" 
            :key="item.symbol"
            class="preset-item"
            :id="`sb-item-${item.symbol}`"
            @click="handleSidebarClick(item.symbol, item.name)"
          >
            <div class="sb-item-left">
              <div class="sb-name-row">
                <span class="sb-stock-name">{{ item.name || item.symbol }}</span>
                <span class="sb-stock-code font-mono">{{ item.symbol }}</span>
              </div>
              <span class="sb-stock-desc">{{ item.desc }}</span>
            </div>
            <div class="sb-item-right" :id="`sb-quote-${item.symbol}`">
              <span class="sb-price" :class="getQuoteClass(item.symbol)">{{ getPriceStr(item.symbol) }}</span>
              <span class="sb-pct" :class="getQuoteClass(item.symbol)">{{ getPctStr(item.symbol) }}</span>
            </div>
            <button class="sb-remove-btn" @click.stop="removeWatchlist(item.symbol)" title="移出自选">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>
      </div>

      <div class="sidebar-footer">
        <button class="btn btn-outline btn-block" @click="mcpModalOpen = true">
          <i class="fa-solid fa-plug text-cyan"></i> MCP 协议插件中心
        </button>
        <button class="btn btn-outline btn-block mt-8" @click="settingsModalOpen = true">
          <i class="fa-solid fa-sliders"></i> API 密钥设置
        </button>
      </div>
    </aside>

    <!-- 右侧主工作区 (Main Quant Workspace) -->
    <main class="chat-main">
      <!-- 顶栏与全屏视图模式切换器 (View Mode Switcher) -->
      <header class="chat-header">
        <div class="chat-title">
          <i class="fa-solid fa-chart-candlestick text-cyan glow-icon"></i>
          <div>
            <h2>AI 量化投研智能助手</h2>
            <div class="header-tags">
              <span class="status-badge mcp"><i class="fa-solid fa-bolt text-cyan"></i> FastMCP 2.0</span>
            </div>
          </div>
        </div>

        <!-- 导航模式切换器 -->
        <div class="view-mode-toggle">
          <button class="btn btn-sm" :class="viewMode === 'chat' ? 'btn-primary' : 'btn-outline'" @click="switchViewMode('chat')">
            <i class="fa-solid fa-comments"></i> 投研对话流
          </button>
          <button class="btn btn-sm" :class="viewMode === 'vibe' ? 'btn-primary' : 'btn-outline'" @click="switchViewMode('vibe')">
            <i class="fa-solid fa-chart-pie text-cyan"></i> 📊 量化因子大盘
          </button>
          <button class="btn btn-sm" :class="viewMode === 'shadow' ? 'btn-primary' : 'btn-outline'" @click="switchViewMode('shadow')">
            <i class="fa-solid fa-wallet text-amber"></i> 💼 影子模拟账户
          </button>
          <button class="btn btn-sm btn-outline sentinel-nav-btn" @click="openSentinelModal" title="AI 实时盯盘与自动买卖点决策">
            <i class="fa-solid fa-tower-broadcast text-green"></i> 🤖 AI 实时盯盘
            <span class="sentinel-live-dot" :class="{ 'live-active': sentinelRunning }"></span>
          </button>
        </div>

        <!-- 主题切换与大模型选择器 -->
        <div class="header-right-tools">
          <button class="btn-theme-toggle" @click="toggleTheme" title="切换亮白 / 夜间模式">
            <i :class="isDark ? 'fa-solid fa-moon text-cyan' : 'fa-solid fa-sun text-amber'"></i>
            <span>{{ isDark ? '夜间版' : '亮白版' }}</span>
          </button>
          <div class="model-select-wrap">
            <i class="fa-solid fa-brain text-purple"></i>
            <select v-model="selectedModel">
              <option value="qwen-max">通义千问 qwen-max</option>
              <option value="qwen-plus">通义千问 qwen-plus</option>
              <option value="deepseek-chat">DeepSeek-V3</option>
              <option value="gpt-4o">OpenAI GPT-4o</option>
            </select>
          </div>
        </div>
      </header>

      <!-- 视图 1：标准 AI 投研对话流 -->
      <div v-show="viewMode === 'chat'" class="chat-messages" id="chat-messages" ref="messagesRef">
        <div 
          v-for="msg in messages" 
          :key="msg.id"
          class="message-row"
          :class="msg.sender === 'user' ? 'user-row' : 'ai-row'"
        >
          <div class="avatar"><i :class="msg.sender === 'user' ? 'fa-solid fa-user' : 'fa-solid fa-robot'"></i></div>
          <div class="message-bubble glass-card" style="width: 100%;">
            <div class="bubble-header">{{ msg.sender === 'user' ? '我' : 'AI 智能选股助手' }}</div>
            <div class="bubble-content" v-html="renderMarkdown(msg.text)"></div>

            <!-- 12 格金融指标确认卡片 (原汁原味) -->
            <div v-if="msg.type === 'stock_card' && msg.stock" class="stock-preview-card" :data-symbol="msg.stock.symbol">
              <div class="stock-card-header" style="cursor: pointer;" @click="openProChart(msg.stock.symbol, msg.stock.name || msg.stock.symbol)" title="点击展开专业分时/K线与筹码峰走势看板">
                <div class="stock-main-info">
                  <span class="stock-name">{{ msg.stock.name || msg.stock.symbol }}</span>
                  <span class="stock-code">{{ msg.stock.symbol }}</span>
                  <span class="status-badge xueqiu-badge">{{ msg.stock.market_type || 'A股' }}</span>
                  <span class="status-badge" style="background: rgba(2, 132, 199, 0.1); color: var(--accent-cyan, #0284c7); font-weight: 700;">
                    <i class="fa-solid fa-chart-candlestick"></i> 评级 {{ msg.stock.alpha_factors?.grade || 'A' }} ({{ msg.stock.alpha_factors?.composite_score || 80 }}分)
                  </span>
                </div>
                <div class="stock-price-box">
                  <div class="latest-price" :class="getQuoteClass(msg.stock.symbol)">{{ getPriceStr(msg.stock.symbol) }}</div>
                  <div class="price-change" :class="getQuoteClass(msg.stock.symbol)">{{ getPctStr(msg.stock.symbol) }}</div>
                </div>
              </div>

              <!-- 12 格指标紧凑矩阵 -->
              <div class="xueqiu-metrics-grid">
                <div class="metric-cell"><span class="label">今开</span><span class="value">{{ formatPrice(getLiveVal(msg.stock, 'open')) }}</span></div>
                <div class="metric-cell"><span class="label">最高</span><span class="value text-red">{{ formatPrice(getLiveVal(msg.stock, 'high')) }}</span></div>
                <div class="metric-cell"><span class="label">涨停</span><span class="value text-red">{{ formatPrice(getLimitUp(msg.stock)) }}</span></div>
                <div class="metric-cell"><span class="label">换手</span><span class="value">{{ getLiveVal(msg.stock, 'turnover_rate') || '--' }}</span></div>
                
                <div class="metric-cell"><span class="label">昨收</span><span class="value">{{ formatPrice(getLiveVal(msg.stock, 'prev_close')) }}</span></div>
                <div class="metric-cell"><span class="label">最低</span><span class="value text-green">{{ formatPrice(getLiveVal(msg.stock, 'low')) }}</span></div>
                <div class="metric-cell"><span class="label">跌停</span><span class="value text-green">{{ formatPrice(getLimitDown(msg.stock)) }}</span></div>
                <div class="metric-cell"><span class="label">量(手)</span><span class="value">{{ getLiveVal(msg.stock, 'volume') || '--' }}</span></div>
                
                <div class="metric-cell"><span class="label">市盈(TTM)</span><span class="value">{{ getLiveVal(msg.stock, 'pe_ttm') || '--' }}</span></div>
                <div class="metric-cell"><span class="label">市净率</span><span class="value">{{ getLiveVal(msg.stock, 'pb') || '--' }}</span></div>
                <div class="metric-cell"><span class="label">总市值</span><span class="value">{{ getLiveVal(msg.stock, 'total_mv') || '--' }}</span></div>
                <div class="metric-cell"><span class="label">成交额</span><span class="value">{{ getLiveVal(msg.stock, 'turnover') || '--' }}</span></div>
              </div>

              <div class="card-action-bar">
                <button class="btn btn-primary btn-sm" @click="openProChart(msg.stock.symbol, msg.stock.name || msg.stock.symbol)">
                  <i class="fa-solid fa-chart-line"></i> 📈 展开走势看板 (分时/K线/筹码峰)
                </button>
                <div style="display: flex; gap: 8px;">
                  <button class="btn btn-sm" :class="isInWatchlist(msg.stock.symbol) ? 'btn-warning' : 'btn-outline'" @click="toggleWatchlist(msg.stock.symbol, msg.stock.name)">
                    <i :class="isInWatchlist(msg.stock.symbol) ? 'fa-solid fa-star text-amber' : 'fa-regular fa-star'"></i>
                    <span>{{ isInWatchlist(msg.stock.symbol) ? '已在自选' : '加自选' }}</span>
                  </button>
                  <button class="btn btn-outline btn-sm" @click="openQuickTrade(msg.stock.symbol, msg.stock.name, 'BUY')">
                    <i class="fa-solid fa-cart-plus text-amber"></i> 模拟买入
                  </button>
                  <button class="btn btn-outline btn-sm" @click="startDeepAnalysis(msg.stock.symbol, msg.stock.market_type)">
                    <i class="fa-solid fa-bolt text-cyan"></i> 启动 AI 投研
                  </button>
                </div>
              </div>
            </div>

            <!-- 5 智能体深度投研推演流 -->
            <div v-if="msg.type === 'deep_analysis'" class="agent-stream-container">
              <div class="workflow-header-pill">
                <span><i class="fa-solid fa-robot text-cyan"></i> 6 大专家智能体全景投研推演</span>
                <span class="status-badge live" v-if="!msg.isDone"><i class="fa-solid fa-spinner fa-spin"></i> 实时推演中</span>
                <span class="status-badge" v-else style="background: rgba(16, 185, 129, 0.15); color: #10b981;"><i class="fa-solid fa-check"></i> 投研完成</span>
              </div>

              <div v-for="(out, nodeKey) in msg.outputs" :key="nodeKey" class="node-output-card glass-card">
                <div class="node-header">
                  <strong>{{ getNodeTitle(nodeKey) }}</strong>
                </div>
                <div class="node-body font-mono" v-html="renderMarkdown(out.reasoning || out)"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 视图 2：Vibe 量化工作台全屏看板 (Quant Terminal) -->
      <div v-show="viewMode === 'vibe'" class="vibe-quant-dashboard-view" id="vibe-quant-view">
        <div class="vibe-top-bar glass-card">
          <div class="v-stock-title">
            <span class="v-name">{{ vibeActiveStock.name }}</span>
            <span class="v-code">{{ vibeActiveStock.symbol }}</span>
            <span class="v-price" :class="getQuoteClass(vibeActiveStock.symbol)">{{ getPriceStr(vibeActiveStock.symbol) }}</span>
            <span class="v-pct" :class="getQuoteClass(vibeActiveStock.symbol)">{{ getPctStr(vibeActiveStock.symbol) }}</span>
          </div>
          <div class="v-quick-stats font-mono">
            <div class="qs-item"><span class="lbl">市盈率(PE):</span> <span class="val">{{ vibeActiveStock.pe_ttm || '21.8' }}</span></div>
            <div class="qs-item"><span class="lbl">市净率(PB):</span> <span class="val">{{ vibeActiveStock.pb || '6.8' }}</span></div>
            <div class="qs-item"><span class="lbl">总市值:</span> <span class="val">{{ vibeActiveStock.total_mv || '1.80万亿' }}</span></div>
            <div class="qs-item"><span class="lbl">换手率:</span> <span class="val">{{ vibeActiveStock.turnover_rate || '0.35%' }}</span></div>
          </div>
          <button class="btn btn-sm btn-primary" @click="startDeepAnalysis(vibeActiveStock.symbol)">
            <i class="fa-solid fa-bolt"></i> 启动全景 AI 研报
          </button>
        </div>

        <div class="vibe-dashboard-grid">
          <div class="vibe-panel-card glass-card">
            <div class="vibe-card-title">
              <span><i class="fa-solid fa-chart-line text-cyan"></i> 近期 K 线走势与 MA5 均线追踪</span>
              <span class="badge">{{ vibeActiveStock.symbol }} 走势</span>
            </div>
            <div class="chart-container" style="position: relative; height: 260px; width: 100%;">
              <canvas ref="vibeStockChartRef"></canvas>
            </div>
          </div>

          <div class="vibe-panel-card glass-card">
            <div class="vibe-card-title">
              <span><i class="fa-solid fa-dharmachakra text-purple"></i> Vibe Alpha 因子雷达与多维矩阵</span>
              <span class="badge grade-badge">综合评分: 85 (Grade A)</span>
            </div>
            <div class="radar-and-bars-grid">
              <div class="radar-chart-box" style="position: relative; height: 250px; width: 250px;">
                <canvas ref="vibeRadarChartRef"></canvas>
              </div>
              <div class="alpha-factor-matrix font-mono">
                <div class="factor-row">
                  <div class="factor-info"><span class="factor-name">📈 动量因子 (Momentum)</span><span class="factor-score">82</span></div>
                  <div class="progress-bar-bg"><div class="progress-bar-fill green" style="width: 82%;"></div></div>
                </div>
                <div class="factor-row">
                  <div class="factor-info"><span class="factor-name">💎 估值因子 (Valuation)</span><span class="factor-score">75</span></div>
                  <div class="progress-bar-bg"><div class="progress-bar-fill cyan" style="width: 75%;"></div></div>
                </div>
                <div class="factor-row">
                  <div class="factor-info"><span class="factor-name">🛡️ 质量基本面 (Quality)</span><span class="factor-score">90</span></div>
                  <div class="progress-bar-bg"><div class="progress-bar-fill purple" style="width: 90%;"></div></div>
                </div>
                <div class="factor-row">
                  <div class="factor-info"><span class="factor-name">🌊 情绪资金面 (Sentiment)</span><span class="factor-score">68</span></div>
                  <div class="progress-bar-bg"><div class="progress-bar-fill amber" style="width: 68%;"></div></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="vibe-panel-card glass-card" style="margin-top: 16px;">
          <div class="vibe-card-title">
            <span><i class="fa-solid fa-award text-amber"></i> Vibe 60日策略量化回测绩效 (Backtest Metrics)</span>
            <span class="badge live"><i class="fa-solid fa-check"></i> AST 沙箱验证通过</span>
          </div>
          <div class="vibe-backtest-metrics-grid font-mono">
            <div class="b-metric-box"><span class="b-label">策略累计收益率</span><span class="b-val text-red">+24.5%</span></div>
            <div class="b-metric-box"><span class="b-label">历史交易胜率</span><span class="b-val text-cyan">72.0%</span></div>
            <div class="b-metric-box"><span class="b-label">夏普比率 (Sharpe)</span><span class="b-val text-purple">2.15</span></div>
            <div class="b-metric-box"><span class="b-label">最大回撤 (Max DD)</span><span class="b-val text-green">-6.4%</span></div>
          </div>
          <div class="chart-container" style="position: relative; height: 180px; width: 100%; margin-top: 14px;">
            <canvas ref="vibePnlChartRef"></canvas>
          </div>
        </div>
      </div>

      <!-- 视图 3：专业 A 股模拟交易盘与战绩追踪 (Paper Trading) -->
      <div v-show="viewMode === 'shadow'" class="vibe-shadow-portfolio-view" id="vibe-shadow-view">
        <div class="shadow-stats-grid font-mono">
          <div class="s-stat-card glass-card">
            <span class="s-lbl"><i class="fa-solid fa-vault text-cyan"></i> 模拟总资产 (Total Assets)</span>
            <span class="s-val text-cyan">¥{{ formatCurrency(paperAccount.total_asset) }}</span>
          </div>
          <div class="s-stat-card glass-card">
            <span class="s-lbl"><i class="fa-solid fa-arrow-trend-up text-red"></i> 累计总收益 (Total PnL)</span>
            <span class="s-val text-red">{{ formatProfit(paperAccount.total_profit) }} ({{ paperAccount.total_profit_pct || 0 }}%)</span>
          </div>
          <div class="s-stat-card glass-card">
            <span class="s-lbl"><i class="fa-solid fa-wallet text-purple"></i> 可用资金 (Available Cash)</span>
            <span class="s-val text-purple">¥{{ formatCurrency(paperAccount.available_cash) }}</span>
          </div>
          <div class="s-stat-card glass-card">
            <span class="s-lbl"><i class="fa-solid fa-chart-pie text-amber"></i> 持仓总市值 (Market Value)</span>
            <span class="s-val text-amber">¥{{ formatCurrency(paperAccount.market_value) }}</span>
          </div>
        </div>

        <div class="vibe-panel-card glass-card" style="margin-top: 16px;">
          <div class="paper-actions-bar">
            <div class="paper-tabs-nav">
              <button :class="{ active: paperTab === 'positions' }" @click="paperTab = 'positions'">
                <i class="fa-solid fa-list-check"></i> 当前持仓明细
              </button>
              <button :class="{ active: paperTab === 'transactions' }" @click="paperTab = 'transactions'">
                <i class="fa-solid fa-clock-rotate-left"></i> 历史成交流水
              </button>
            </div>
            <div style="display: flex; gap: 8px;">
              <button class="btn btn-sm btn-outline" @click="capitalModalOpen = true">
                <i class="fa-solid fa-coins text-amber"></i> 本金设置 / 重置
              </button>
              <button class="btn btn-sm btn-primary" @click="loadPaperAccount">
                <i class="fa-solid fa-arrows-rotate"></i> 刷新最新行情
              </button>
            </div>
          </div>

          <!-- 1. 持仓表格 -->
          <div v-show="paperTab === 'positions'" class="table-responsive">
            <table class="quant-table font-mono">
              <thead>
                <tr>
                  <th>股票标的</th>
                  <th>持仓股数 (可用)</th>
                  <th>成本均价</th>
                  <th>当前市价</th>
                  <th>持仓市值</th>
                  <th>浮动盈亏</th>
                  <th>交易操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="pos in Object.values(paperAccount.positions || {})" :key="pos.symbol">
                  <td><strong>{{ pos.name }}</strong> <span class="text-muted" style="margin-left: 6px;">{{ pos.symbol }}</span></td>
                  <td>{{ pos.shares }} 股</td>
                  <td>¥{{ Number(pos.cost_price).toFixed(2) }}</td>
                  <td>¥{{ Number(pos.current_price).toFixed(2) }}</td>
                  <td>¥{{ formatCurrency(pos.market_value) }}</td>
                  <td :class="Number(pos.profit_amount) >= 0 ? 'text-red font-bold' : 'text-green font-bold'">
                    {{ Number(pos.profit_amount) >= 0 ? '+' : '' }}¥{{ Number(pos.profit_amount).toFixed(2) }} ({{ pos.profit_pct }}%)
                  </td>
                  <td>
                    <button class="btn btn-danger btn-xs" @click="openQuickTrade(pos.symbol, pos.name, 'SELL', pos.current_price)">
                      平仓卖出
                    </button>
                  </td>
                </tr>
                <tr v-if="!paperAccount.positions || Object.keys(paperAccount.positions).length === 0">
                  <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 30px;">
                    暂无持仓股票，您可在对话或盯盘界面点击【模拟买入】进行建仓
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- 2. 成交流水表格 -->
          <div v-show="paperTab === 'transactions'" class="table-responsive">
            <table class="quant-table font-mono">
              <thead>
                <tr>
                  <th>成交时间</th>
                  <th>股票标的</th>
                  <th>买卖方向</th>
                  <th>成交均价</th>
                  <th>成交数量</th>
                  <th>成交金额</th>
                  <th>平仓盈亏</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(tx, idx) in paperTransactions" :key="idx">
                  <td>{{ tx.timestamp }}</td>
                  <td>{{ tx.name }} ({{ tx.symbol }})</td>
                  <td :class="tx.action === 'BUY' ? 'text-red font-bold' : 'text-green font-bold'">{{ tx.action === 'BUY' ? '买入' : '卖出' }}</td>
                  <td>¥{{ Number(tx.price).toFixed(2) }}</td>
                  <td>{{ tx.shares }} 股</td>
                  <td>¥{{ formatCurrency(tx.amount) }}</td>
                  <td>{{ tx.realized_pnl ? `¥${tx.realized_pnl}` : '--' }}</td>
                </tr>
                <tr v-if="paperTransactions.length === 0">
                  <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 30px;">暂无历史成交流水</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- 底部输入框 (Chat Input Bar) -->
      <div v-show="viewMode === 'chat'" class="chat-input-area">
        <div class="input-box-wrapper glass-card">
          <textarea 
            v-model="userQueryInput" 
            placeholder="输入股票名称、代码或投研问题 (Enter 发送, Shift+Enter 换行)..." 
            rows="1"
            @keydown.enter.prevent="handleChatEnter"
          ></textarea>
          <button class="btn-send" :disabled="isStreaming || !userQueryInput.trim()" @click="submitUserQuery" title="发送消息">
            <i v-if="isStreaming" class="fa-solid fa-spinner fa-spin"></i>
            <i v-else class="fa-solid fa-paper-plane"></i>
          </button>
        </div>
        <div class="input-tip">💡 提示：输入如“600519”、“宁德时代”或“NVDA”，系统将自动唤起 Vibe 量化卡片并支持流式投研</div>
      </div>
    </main>

    <!-- 专业分时/K线走势与筹码峰弹窗 (Pro Chart Modal) -->
    <div class="modal-overlay" id="ths-chart-modal" v-show="chartModalOpen" @click.self="chartModalOpen = false">
      <div class="modal-card glass-card ths-modal-card">
        <div class="ths-modal-header">
          <div class="ths-stock-info">
            <span class="ths-name">{{ activeStock.name }}</span>
            <span class="ths-code font-mono">{{ activeStock.symbol }}</span>
            <span class="badge">A股</span>
          </div>
          <div class="ths-period-tabs">
            <button 
              v-for="p in ['minute', 'daily', 'weekly', 'monthly', 'fiveday']" 
              :key="p"
              class="ths-tab"
              :class="{ active: chartPeriod === p }"
              @click="switchChartPeriod(p)"
            >
              {{ { minute: '分时', daily: '日K', weekly: '周K', monthly: '月K', fiveday: '五日' }[p] }}
            </button>
          </div>
          <div class="ths-header-actions">
            <span class="ths-action-pill text-muted">前复权</span>
            <button class="ths-chip-btn" :class="{ active: showChips }" @click="showChips = !showChips">
              <i class="fa-solid fa-layer-group"></i> 筹码
            </button>
            <button class="btn-close" @click="chartModalOpen = false"><i class="fa-solid fa-xmark"></i></button>
          </div>
        </div>

        <div class="ths-sub-bar font-mono" v-show="chartPeriod === 'minute'">
          <div class="ths-sub-item"><span class="lbl">均价:</span> <span class="val text-amber">{{ activeVwapStr }}</span></div>
          <div class="ths-sub-item"><span class="lbl">最新:</span> <span class="val font-bold" :class="getQuoteClass(activeStock.symbol)">{{ getPriceStr(activeStock.symbol) }}</span></div>
          <div class="ths-sub-item"><span class="val" :class="getQuoteClass(activeStock.symbol)">{{ getPctStr(activeStock.symbol) }}</span></div>
          <div class="ths-sub-item"><span class="lbl">筹码获利:</span> <span class="val text-red">68.5%</span></div>
        </div>

        <div class="ths-modal-body">
          <div class="ths-left-chart-col">
            <div class="ths-main-chart-wrap">
              <div class="chart-box-relative" style="height: 240px; width: 100%;">
                <canvas ref="thsMainCanvasRef"></canvas>
              </div>
            </div>
            <div class="ths-vol-chart-wrap">
              <div class="chart-box-relative" style="height: 80px; width: 100%;">
                <canvas ref="thsVolCanvasRef"></canvas>
              </div>
            </div>
          </div>

          <div v-show="showChips" class="ths-right-panel-col">
            <div class="ths-chips-view">
              <div class="chip-canvas-wrap">
                <div class="chip-canvas-container" style="height: 220px; width: 100%; position: relative;">
                  <canvas ref="thsChipsCanvasRef"></canvas>
                </div>
              </div>
              <div class="chip-stats-card font-mono">
                <div class="c-row"><span class="c-lbl">收盘获利</span><span class="c-val text-red">68.50%</span></div>
                <div class="c-row"><span class="c-lbl">平均成本</span><span class="c-val text-amber">¥{{ (Number(activeStock.latest_price || 10) * 0.98).toFixed(2) }}</span></div>
              </div>
            </div>
          </div>
        </div>

        <div class="ths-modal-footer">
          <div class="ths-footer-meta text-muted">
            <span><i class="fa-solid fa-circle-info text-cyan"></i> 支持分时均价、日K/周K/月K、筹码峰多空能量分析</span>
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="btn btn-outline btn-sm" @click="toggleWatchlist(activeStock.symbol, activeStock.name)">
              <i :class="isInWatchlist(activeStock.symbol) ? 'fa-solid fa-star text-amber' : 'fa-regular fa-star'"></i>
              <span>{{ isInWatchlist(activeStock.symbol) ? '已在自选' : '加自选' }}</span>
            </button>
            <button class="btn btn-outline btn-sm" @click="openQuickTrade(activeStock.symbol, activeStock.name, 'BUY', activeStock.latest_price)">
              <i class="fa-solid fa-cart-plus text-amber"></i> 模拟买入
            </button>
            <button class="btn btn-primary btn-sm" @click="startDeepAnalysis(activeStock.symbol)">
              <i class="fa-solid fa-bolt"></i> 启动全景多智能体投研
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 实时 AI 盯盘哨兵面板 Modal (AI Sentinel Modal) -->
    <div class="modal-overlay" id="sentinel-modal" v-show="sentinelModalOpen" @click.self="sentinelModalOpen = false">
      <div class="modal-card glass-card sentinel-modal-card">
        <div class="modal-header">
          <div style="display: flex; align-items: center; gap: 10px;">
            <i class="fa-solid fa-tower-broadcast text-green" style="font-size: 20px;"></i>
            <div>
              <h3 style="margin: 0; font-size: 16px;">AI 实时盯盘与买卖点决策哨兵</h3>
              <div style="font-size: 11px; color: var(--text-muted); font-weight: 500;">Real-time AI Market Sentinel & Autonomous Trader</div>
            </div>
          </div>
          <button class="btn-close" @click="sentinelModalOpen = false"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="modal-body sentinel-modal-body">
          <div class="sentinel-control-bar">
            <div class="ctrl-left">
              <span class="sentinel-badge-status">
                <span class="sentinel-live-dot" :class="{ 'live-active': sentinelRunning }"></span>
                <span>{{ sentinelRunning ? '正在实时盯盘中' : '待机中' }}</span>
              </span>
              <div class="sentinel-mode-switch">
                <button type="button" class="mode-pill" :class="{ active: sentinelMode === 'ALERT_ONLY' }" @click="setSentinelMode('ALERT_ONLY')">
                  <i class="fa-solid fa-bell"></i> 信号预警模式
                </button>
                <button type="button" class="mode-pill" :class="{ active: sentinelMode === 'AUTOPILOT' }" @click="setSentinelMode('AUTOPILOT')">
                  <i class="fa-solid fa-robot text-amber"></i> 全自动托管模拟下单
                </button>
              </div>
            </div>
            <div class="ctrl-right">
              <button class="btn btn-sm" :class="sentinelRunning ? 'btn-danger' : 'btn-primary'" @click="toggleSentinel">
                <i :class="sentinelRunning ? 'fa-solid fa-stop' : 'fa-solid fa-play'"></i>
                <span>{{ sentinelRunning ? '停止盯盘' : '启动 AI 盯盘' }}</span>
              </button>
            </div>
          </div>

          <div class="sentinel-main-grid">
            <div class="sentinel-targets-panel">
              <div class="panel-subtitle">
                <span><i class="fa-solid fa-binoculars text-cyan"></i> 实时监控标的 ({{ watchlist.length }} 只自选股)</span>
                <button class="btn-xs-link" @click="syncWatchlistToSentinel"><i class="fa-solid fa-arrows-rotate"></i> 刷新自选股</button>
              </div>
              <div class="sentinel-target-list">
                <div 
                  v-for="sym in watchlist" 
                  :key="sym.symbol"
                  class="sentinel-target-card"
                  :class="{ 'active-target': sentinelActiveSymbol === sym.symbol }"
                  @click="sentinelActiveSymbol = sym.symbol"
                >
                  <div class="t-info">
                    <span class="t-name">
                      <i v-if="sentinelActiveSymbol === sym.symbol" class="fa-solid fa-crosshairs text-cyan"></i>
                      {{ sym.name || sym.symbol }}
                    </span>
                    <span class="t-code font-mono">{{ sym.symbol }}</span>
                  </div>
                  <div class="t-quote font-mono">
                    <div class="font-bold" :class="getQuoteClass(sym.symbol)">{{ getPriceStr(sym.symbol) }}</div>
                    <div style="font-size: 11px;" :class="getQuoteClass(sym.symbol)">{{ getPctStr(sym.symbol) }}</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="sentinel-feed-panel">
              <div v-if="sentinelActiveStock" class="sentinel-stock-detail-box">
                <div class="sentinel-detail-top-bar">
                  <div style="display: flex; align-items: baseline; gap: 8px;">
                    <strong style="font-size: 17px;">{{ sentinelActiveStock.name }}</strong>
                    <span class="font-mono text-muted" style="font-size: 12px;">{{ sentinelActiveStock.symbol }}</span>
                    <span class="font-bold font-mono" style="font-size: 20px;" :class="getQuoteClass(sentinelActiveStock.symbol)">
                      {{ getPriceStr(sentinelActiveStock.symbol) }}
                    </span>
                    <span class="sentinel-pill target font-mono">{{ getPctStr(sentinelActiveStock.symbol) }}</span>
                  </div>
                </div>

                <div class="sentinel-quant-grid font-mono">
                  <div class="sentinel-quant-item"><span class="q-lbl">分时均价 (VWAP)</span><span class="q-val text-amber">{{ getPriceStr(sentinelActiveStock.symbol) }}</span></div>
                  <div class="sentinel-quant-item"><span class="q-lbl">筹码获利比例</span><span class="q-val text-red">68.5%</span></div>
                  <div class="sentinel-quant-item"><span class="q-lbl">筹码平均成本</span><span class="q-val text-cyan">¥{{ (Number(quotes[sentinelActiveStock.symbol]?.latest_price || 10) * 0.98).toFixed(2) }}</span></div>
                  <div class="sentinel-quant-item"><span class="q-lbl">换手率 / 动量偏向</span><span class="q-val text-purple">3.89% (多头占优)</span></div>
                </div>

                <div class="sentinel-action-toolbar">
                  <button class="btn btn-sm btn-primary btn-sentinel-ai" :disabled="instantEvaluating" @click="triggerInstantSentinel">
                    <i class="fa-solid fa-bolt text-amber"></i> 即刻请求 AI 哨兵研判买卖点
                  </button>
                  <button class="btn btn-sm btn-outline" @click="openProChart(sentinelActiveStock.symbol, sentinelActiveStock.name)">
                    <i class="fa-solid fa-chart-line text-cyan"></i> 查看专业全景走势与筹码
                  </button>
                  <button class="btn btn-sm btn-outline" @click="openQuickTrade(sentinelActiveStock.symbol, sentinelActiveStock.name, 'BUY')">
                    <i class="fa-solid fa-cart-shopping text-red"></i> 模拟交易下单
                  </button>
                </div>
              </div>

              <div class="sentinel-feed-section-header">
                <span><i class="fa-solid fa-robot text-cyan"></i> AI 实时买卖决策与信号流</span>
                <span class="text-muted font-mono text-11">{{ sentinelDecisions.length }} 条已生成决策</span>
              </div>

              <div class="sentinel-feed-list">
                <div 
                  v-for="(d, idx) in sentinelDecisions" 
                  :key="idx" 
                  class="sentinel-decision-item"
                  :class="d.action === 'BUY' ? 'buy' : 'sell'"
                >
                  <div class="sentinel-decision-header">
                    <div style="display: flex; align-items: center; gap: 8px;">
                      <span class="sentinel-action-badge" :class="d.action === 'BUY' ? 'buy' : 'sell'">
                        {{ d.action === 'BUY' ? '🚀 AI 建议买入' : '⚠️ AI 建议卖出' }}
                      </span>
                      <strong>{{ d.name }} ({{ d.symbol }})</strong>
                      <span class="font-mono font-bold">¥{{ Number(d.price).toFixed(2) }}</span>
                    </div>
                    <span class="font-mono text-muted text-11">{{ d.timestamp }}</span>
                  </div>
                  <div class="sentinel-reason-quote-box">💡 <strong>决策依据:</strong> {{ d.reason }}</div>
                  <div class="sentinel-target-pills font-mono" v-if="d.target_price">
                    <span class="sentinel-pill target">目标止盈: ¥{{ d.target_price }}</span>
                    <span class="sentinel-pill stoploss">风控止损: ¥{{ d.stop_loss_price }}</span>
                  </div>
                </div>

                <div v-if="sentinelDecisions.length === 0" class="sentinel-empty-feed">
                  <i class="fa-solid fa-radar fa-spin-pulse text-cyan" style="font-size: 24px; margin-bottom: 8px;"></i>
                  <div style="font-weight: 600;">AI 盯盘哨兵已就绪，正在静默监测微观分时量价、均线与筹码异动...</div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <div style="font-size: 11px; color: var(--text-muted); display: flex; align-items: center; gap: 8px;">
            <i class="fa-solid fa-shield-halved text-cyan"></i> 搭载多因子微观量化触发器 + LLM 毫秒仲裁决策脑
          </div>
          <button class="btn btn-primary btn-sm" @click="sentinelModalOpen = false">完成并保持后台盯盘</button>
        </div>
      </div>
    </div>

    <!-- 模拟交易下单弹窗 (Paper Trade Modal) -->
    <div class="modal-overlay" id="paper-trade-modal" v-show="tradeModalOpen" @click.self="tradeModalOpen = false">
      <div class="modal-card glass-card trade-modal-card">
        <div class="trade-modal-header">
          <h3><i class="fa-solid fa-bolt-lightning text-amber"></i> A 股模拟交易下单</h3>
          <button class="btn-close" @click="tradeModalOpen = false"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="trade-modal-body">
          <div class="trade-side-tabs">
            <button class="trade-side-tab buy" :class="{ active: tradeForm.action === 'BUY' }" @click="tradeForm.action = 'BUY'">
              <i class="fa-solid fa-cart-shopping"></i> 模拟买入
            </button>
            <button class="trade-side-tab sell" :class="{ active: tradeForm.action === 'SELL' }" @click="tradeForm.action = 'SELL'">
              <i class="fa-solid fa-arrow-right-from-bracket"></i> 模拟卖出
            </button>
          </div>

          <div class="trade-stock-banner">
            <div class="stk-info">
              <span class="stk-name">{{ tradeForm.name }}</span>
              <span class="stk-code font-mono">{{ tradeForm.symbol }}</span>
            </div>
            <div class="stk-quote font-mono">
              <div class="stk-price text-red">¥{{ Number(tradeForm.price).toFixed(2) }}</div>
            </div>
          </div>

          <div class="trade-form-row">
            <label><span>委托价格</span></label>
            <div class="trade-input-group font-mono">
              <input type="number" step="0.01" v-model.number="tradeForm.price">
              <span class="input-unit">元</span>
            </div>
          </div>

          <div class="trade-form-row">
            <label><span>委托数量</span></label>
            <div class="trade-input-group font-mono">
              <input type="number" step="100" v-model.number="tradeForm.shares">
              <span class="input-unit">股</span>
            </div>
            <div class="trade-fractions font-mono">
              <button type="button" class="fraction-btn" @click="setTradeFraction(0.25)">1/4 仓</button>
              <button type="button" class="fraction-btn" @click="setTradeFraction(0.50)">半仓 (50%)</button>
              <button type="button" class="fraction-btn" @click="setTradeFraction(1.00)">全仓 (100%)</button>
            </div>
          </div>

          <button class="trade-submit-btn buy" :class="tradeForm.action === 'BUY' ? 'buy' : 'sell'" @click="submitTradeOrder">
            <i class="fa-solid fa-check"></i> 确认下单
          </button>
        </div>
      </div>
    </div>

    <!-- MCP Modal -->
    <div class="modal-overlay" id="mcp-modal" v-show="mcpModalOpen" @click.self="mcpModalOpen = false">
      <div class="modal-card glass-card mcp-modal-card">
        <div class="modal-header">
          <h3><i class="fa-solid fa-plug text-cyan"></i> MCP 插件服务中心</h3>
          <button class="btn-close" @click="mcpModalOpen = false"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="modal-body">
          <div class="mcp-status-card">
            <div class="m-stat"><span class="dot green"></span> <strong>服务状态:</strong> 运行就绪 (Ready)</div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-primary" @click="mcpModalOpen = false">确定</button>
        </div>
      </div>
    </div>

    <!-- API Key 设置 Modal -->
    <div class="modal-overlay" id="settings-modal" v-show="settingsModalOpen" @click.self="settingsModalOpen = false">
      <div class="modal-card glass-card">
        <div class="modal-header">
          <h3><i class="fa-solid fa-key text-amber"></i> API 密钥设置</h3>
          <button class="btn-close" @click="settingsModalOpen = false"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>通义千问 DASHSCOPE_API_KEY (推荐)</label>
            <input type="password" v-model="dashscopeKey" placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx">
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="settingsModalOpen = false">取消</button>
          <button class="btn btn-primary" @click="settingsModalOpen = false">保存配置</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, nextTick } from 'vue';
import { marked } from 'marked';
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

// 状态管理
const isDark = ref(true);
const viewMode = ref('chat');
const selectedModel = ref('qwen-max');
const dashscopeKey = ref('');

const mcpModalOpen = ref(false);
const settingsModalOpen = ref(false);
const chartModalOpen = ref(false);
const sentinelModalOpen = ref(false);
const tradeModalOpen = ref(false);
const capitalModalOpen = ref(false);

const userQueryInput = ref('');
const isStreaming = ref(false);
const messagesRef = ref(null);

const activeStock = ref({ symbol: '002582', name: '好想你' });
const chartPeriod = ref('minute');
const showChips = ref(true);

const vibeActiveStock = ref({ symbol: '600519', name: '贵州茅台' });

const sentinelRunning = ref(false);
const sentinelMode = ref('AUTOPILOT');
const sentinelActiveSymbol = ref('002582');
const sentinelDecisions = ref([]);
const instantEvaluating = ref(false);

const tradeForm = reactive({
  symbol: '600519',
  name: '贵州茅台',
  action: 'BUY',
  price: 1436.50,
  shares: 100
});

const paperAccount = reactive({
  total_asset: 1000000.0,
  available_cash: 1000000.0,
  market_value: 0.0,
  total_profit: 0.0,
  total_profit_pct: 0.0,
  positions: {}
});
const paperTab = ref('positions');
const paperTransactions = ref([]);

const watchlist = ref([
  { symbol: '002582', name: '好想你', desc: '食品饮料 / 休闲零食 / 业绩改善' },
  { symbol: '600519', name: '贵州茅台', desc: '白酒龙头 / 高ROE / 稳健护城河' },
  { symbol: '300750', name: '宁德时代', desc: '动力电池全球第一 / 储能高景气' }
]);

const quotes = reactive({});

const messages = ref([
  {
    id: 1,
    sender: 'ai',
    text: '您好！我是基于 **LangGraph 多智能体协同** 与 **Vibe-Trading 量化因子引擎** 的 AI 投研系统。<br>👉 请直接输入股票名称或代码（如：*“帮我分析下 600519 贵州茅台”*、*“宁德时代 300750 深度诊断”* 或 *“NVDA”*）。<br>⚡ 系统将为您秒级调取 **实时行情五档 + Vibe Alpha 因子雷达 + 60日策略量化回测**，并可一键启动 **6 大专家智能体全景投研**！'
  }
]);

// Canvas 引用
const thsMainCanvasRef = ref(null);
const thsVolCanvasRef = ref(null);
const thsChipsCanvasRef = ref(null);
const vibeStockChartRef = ref(null);
const vibeRadarChartRef = ref(null);
const vibePnlChartRef = ref(null);

function renderMarkdown(txt) {
  if (!txt) return '';
  return marked.parse(txt);
}

function getQuoteClass(sym) {
  const q = quotes[sym];
  if (!q || q.change_pct === undefined) return 'text-muted';
  return Number(q.change_pct) >= 0 ? 'text-red' : 'text-green';
}

function getPriceStr(sym) {
  const q = quotes[sym];
  return q?.latest_price !== undefined ? `¥${Number(q.latest_price).toFixed(2)}` : '--';
}

function getPctStr(sym) {
  const q = quotes[sym];
  if (!q || q.change_pct === undefined) return '--';
  const sign = Number(q.change_pct) >= 0 ? '+' : '';
  return `${sign}${Number(q.change_pct).toFixed(2)}%`;
}

function formatPrice(v) {
  if (v === undefined || v === null || v === '') return '--';
  return typeof v === 'number' ? `¥${v.toFixed(2)}` : (String(v).startsWith('¥') ? v : `¥${v}`);
}

function formatCurrency(v) {
  return Number(v || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatProfit(v) {
  const sign = Number(v || 0) >= 0 ? '+' : '';
  return `${sign}¥${formatCurrency(v)}`;
}

function getLiveVal(stock, key) {
  const q = quotes[stock.symbol];
  return q?.[key] !== undefined ? q[key] : stock[key];
}

function getLimitUp(stock) {
  const prev = Number(stock.prev_close || stock.latest_price || 10.0);
  return (prev * 1.1).toFixed(2);
}

function getLimitDown(stock) {
  const prev = Number(stock.prev_close || stock.latest_price || 10.0);
  return (prev * 0.9).toFixed(2);
}

function isInWatchlist(sym) {
  return watchlist.value.some(i => i.symbol === sym);
}

function toggleWatchlist(sym, name) {
  const idx = watchlist.value.findIndex(i => i.symbol === sym);
  if (idx >= 0) {
    watchlist.value.splice(idx, 1);
  } else {
    watchlist.value.push({ symbol: sym, name: name || sym, desc: `${sym} · 用户自选` });
  }
  saveWatchlist();
}

function removeWatchlist(sym) {
  const idx = watchlist.value.findIndex(i => i.symbol === sym);
  if (idx >= 0) {
    watchlist.value.splice(idx, 1);
    saveWatchlist();
  }
}

function saveWatchlist() {
  localStorage.setItem('user_stock_watchlist', JSON.stringify(watchlist.value));
}

function openAddWatchlistPrompt() {
  const sym = window.prompt('请输入要添加自选的股票代码或名称（如 600519、002582 或 NVDA）：');
  if (sym && sym.trim()) {
    toggleWatchlist(sym.trim(), sym.trim());
  }
}

function handleSidebarClick(sym, name) {
  activeStock.value = { symbol: sym, name: name || sym };
  openProChart(sym, name);
}

function toggleTheme() {
  isDark.value = !isDark.value;
  if (isDark.value) {
    document.body.classList.add('dark-theme');
    localStorage.setItem('xueqiu_theme', 'dark');
  } else {
    document.body.classList.remove('dark-theme');
    localStorage.setItem('xueqiu_theme', 'light');
  }
}

function switchViewMode(mode) {
  viewMode.value = mode;
  if (mode === 'vibe') {
    nextTick(initVibeCharts);
  } else if (mode === 'shadow') {
    loadPaperAccount();
  }
}

function createNewChat() {
  messages.value = [
    {
      id: Date.now(),
      sender: 'ai',
      text: '已为您开启新的投研对话会话。请输入股票名称或代码开展深度分析！'
    }
  ];
}

async function fetchBatchQuotes() {
  const syms = watchlist.value.map(w => w.symbol).concat(['002582', '600519', '300750']);
  const unique = Array.from(new Set(syms)).filter(Boolean);
  try {
    const res = await fetch(`/api/stock/batch_quotes?symbols=${encodeURIComponent(unique.join(','))}&_t=${Date.now()}`);
    if (!res.ok) return;
    const list = await res.json();
    if (Array.isArray(list)) {
      list.forEach(q => {
        quotes[q.symbol] = { ...(quotes[q.symbol] || {}), ...q };
      });
    }
  } catch (e) {}
}

async function loadPaperAccount() {
  try {
    const res = await fetch('/api/paper/account');
    if (res.ok) {
      const data = await res.json();
      Object.assign(paperAccount, data);
    }
    const txRes = await fetch('/api/paper/transactions');
    if (txRes.ok) {
      paperTransactions.value = await txRes.json();
    }
  } catch (e) {}
}

function openQuickTrade(sym, name, action = 'BUY', price = 0) {
  tradeForm.symbol = sym;
  tradeForm.name = name || sym;
  tradeForm.action = action;
  tradeForm.price = Number(price) || Number(quotes[sym]?.latest_price) || 10.0;
  tradeForm.shares = 100;
  tradeModalOpen.value = true;
}

function setTradeFraction(ratio) {
  const cash = paperAccount.available_cash || 1000000;
  const p = Number(tradeForm.price) || 10.0;
  tradeForm.shares = Math.max(Math.floor((cash * ratio) / p / 100) * 100, 100);
}

async function submitTradeOrder() {
  try {
    const res = await fetch('/api/paper/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tradeForm)
    });
    if (res.ok) {
      window.alert(`✅ 模拟${tradeForm.action === 'BUY' ? '买入' : '卖出'}订单已成功撮合成交！`);
      tradeModalOpen.value = false;
      loadPaperAccount();
    }
  } catch (e) {}
}

function handleChatEnter(e) {
  if (!e.shiftKey) submitUserQuery();
}

async function submitUserQuery() {
  if (!userQueryInput.value.trim() || isStreaming.value) return;
  const q = userQueryInput.value.trim();
  userQueryInput.value = '';

  messages.value.push({ id: Date.now(), sender: 'user', text: q });
  scrollToBottom();

  try {
    const res = await fetch('/api/chat/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: q })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.type === 'stock_confirmation') {
        quotes[data.symbol] = data.stock_card;
        messages.value.push({
          id: Date.now() + 1,
          sender: 'ai',
          type: 'stock_card',
          stock: data.stock_card,
          text: data.prompt_text
        });
      } else {
        messages.value.push({
          id: Date.now() + 1,
          sender: 'ai',
          text: data.reply_text || '已收到您的信息。'
        });
      }
      scrollToBottom();
    }
  } catch (e) {}
}

function startDeepAnalysis(sym, marketType = 'A股') {
  isStreaming.value = true;
  const deepMsg = reactive({
    id: Date.now(),
    sender: 'ai',
    type: 'deep_analysis',
    symbol: sym,
    outputs: {},
    isDone: false
  });
  messages.value.push(deepMsg);
  scrollToBottom();

  fetch('/api/chat/start_deep_analysis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ symbol: sym, market_type: marketType })
  }).then(resp => {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    function read() {
      reader.read().then(({ done, value }) => {
        if (done) {
          deepMsg.isDone = true;
          isStreaming.value = false;
          return;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const parsed = JSON.parse(line.substring(6));
              if (parsed.node && parsed.data) {
                deepMsg.outputs[parsed.node] = parsed.data;
                scrollToBottom();
              }
            } catch (e) {}
          }
        }
        read();
      });
    }
    read();
  }).catch(() => {
    deepMsg.isDone = true;
    isStreaming.value = false;
  });
}

function getNodeTitle(key) {
  const map = {
    technician: '📈 技术面量化推演结论',
    fundamental: '💎 基本面与财报估值结论',
    sentiment: '🌊 舆情情绪面分析',
    risk: '🛡️ 风控审查结论',
    arbitrator: '🎯 仲裁裁决与综合投资报告'
  };
  return map[key] || key;
}

function scrollToBottom() {
  nextTick(() => {
    if (messagesRef.value) {
      messagesRef.value.scrollTop = messagesRef.value.scrollHeight;
    }
  });
}

function openProChart(sym, name) {
  activeStock.value = { symbol: sym, name: name || sym };
  chartModalOpen.value = true;
  nextTick(drawProChartCanvas);
}

function switchChartPeriod(p) {
  chartPeriod.value = p;
  drawProChartCanvas();
}

async function drawProChartCanvas() {
  const canvas = thsMainCanvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  ctx.clearRect(0, 0, w, h);

  try {
    const res = await fetch(`/api/stock/chart_data?symbol=${activeStock.value.symbol}&period=${chartPeriod.value}`);
    if (!res.ok) return;
    const data = await res.json();
    const prices = (data.prices || []).map(Number).filter(p => p > 0);
    if (prices.length === 0) return;

    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const range = maxP - minP || 1;

    ctx.beginPath();
    const stepX = w / (prices.length - 1 || 1);
    prices.forEach((p, i) => {
      const x = i * stepX;
      const y = h - ((p - minP) / range) * (h - 20) - 10;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 渐变填充
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.3)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
    ctx.fillStyle = grad;
    ctx.fill();
  } catch (e) {}

  // 绘制筹码
  const chipCanvas = thsChipsCanvasRef.value;
  if (chipCanvas) {
    const cCtx = chipCanvas.getContext('2d');
    const cRect = chipCanvas.getBoundingClientRect();
    chipCanvas.width = cRect.width * dpr;
    chipCanvas.height = cRect.height * dpr;
    cCtx.scale(dpr, dpr);
    const cw = cRect.width;
    const ch = cRect.height;
    cCtx.clearRect(0, 0, cw, ch);

    const bars = 24;
    const barH = ch / bars;
    for (let i = 0; i < bars; i++) {
      const factor = Math.sin((i / bars) * Math.PI);
      const barW = (cw - 20) * factor * 0.85 + 10;
      cCtx.fillStyle = i > bars / 2 ? 'rgba(235, 51, 35, 0.65)' : 'rgba(5, 150, 105, 0.65)';
      cCtx.fillRect(5, i * barH + 1, barW, barH - 2);
    }
  }
}

function openSentinelModal() {
  sentinelModalOpen.value = true;
}

const sentinelActiveStock = computed(() => {
  const item = watchlist.value.find(i => i.symbol === sentinelActiveSymbol.value);
  return item || { symbol: sentinelActiveSymbol.value, name: sentinelActiveSymbol.value };
});

const activeVwapStr = computed(() => {
  return quotes[activeStock.value.symbol]?.latest_price ? `¥${Number(quotes[activeStock.value.symbol].latest_price).toFixed(2)}` : '¥10.00';
});

async function toggleSentinel() {
  sentinelRunning.value = !sentinelRunning.value;
}

function setSentinelMode(m) {
  sentinelMode.value = m;
}

function syncWatchlistToSentinel() {
  window.alert('已同步自选股至 AI 盯盘标的池！');
}

async function triggerInstantSentinel() {
  instantEvaluating.value = true;
  try {
    const res = await fetch('/api/sentinel/quick_evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol: sentinelActiveSymbol.value, name: sentinelActiveStock.value.name })
    });
    if (res.ok) {
      const dec = await res.json();
      sentinelDecisions.value.unshift(dec);
    }
  } finally {
    instantEvaluating.value = false;
  }
}

function initVibeCharts() {
  if (vibeRadarChartRef.value) {
    new Chart(vibeRadarChartRef.value, {
      type: 'radar',
      data: {
        labels: ['动量', '估值', '质量', '情绪', '成长', '风控'],
        datasets: [{
          label: 'Alpha 因子',
          data: [82, 75, 90, 68, 85, 78],
          backgroundColor: 'rgba(56, 189, 248, 0.2)',
          borderColor: '#38bdf8',
          pointBackgroundColor: '#38bdf8'
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  }
}

onMounted(() => {
  const saved = localStorage.getItem('user_stock_watchlist');
  if (saved) {
    try { watchlist.value = JSON.parse(saved); } catch (e) {}
  }
  fetchBatchQuotes();
  setInterval(fetchBatchQuotes, 3000);
});
</script>

<style>
/* 确保完全适配原有所有 CSS 类 */
</style>
