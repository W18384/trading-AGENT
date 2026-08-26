// ==========================================================================
// trading-AGENT Vibe Quant & Multi-Agent Interactive Engine
// ==========================================================================

let currentSessionId = generateUUID();
let currentThreadHistory = [];
let pendingStockTarget = null;
let activeStockData = null;

let stockChartInstance = null;
let radarChartInstance = null;
let pnlChartInstance = null;

document.addEventListener('DOMContentLoaded', () => {
    initAppTheme();
    initChatApp();
    loadConfig();
    renderSidebarWatchlist();
    startSidebarWatchlistPolling();
    initSentinelSystem();
    // 默认加载示例股票 (600519) 到量化终端
    loadStockToQuantDashboard("600519", "贵州茅台");
});

function initAppTheme() {
    const saved = localStorage.getItem('xueqiu_theme');
    if (saved === 'dark') {
        document.body.classList.add('dark-theme');
        const icon = document.getElementById('theme-icon');
        const txt = document.getElementById('theme-text');
        if (icon) icon.className = 'fa-solid fa-moon text-cyan';
        if (txt) txt.innerText = '夜间版';
    } else {
        document.body.classList.remove('dark-theme');
        const icon = document.getElementById('theme-icon');
        const txt = document.getElementById('theme-text');
        if (icon) icon.className = 'fa-solid fa-sun text-amber';
        if (txt) txt.innerText = '亮白版';
    }
}

function toggleAppTheme() {
    const isDark = document.body.classList.contains('dark-theme');
    if (isDark) {
        document.body.classList.remove('dark-theme');
        localStorage.setItem('xueqiu_theme', 'light');
        document.getElementById('theme-icon').className = 'fa-solid fa-sun text-amber';
        document.getElementById('theme-text').innerText = '亮白版';
    } else {
        document.body.classList.add('dark-theme');
        localStorage.setItem('xueqiu_theme', 'dark');
        document.getElementById('theme-icon').className = 'fa-solid fa-moon text-cyan';
        document.getElementById('theme-text').innerText = '夜间版';
    }
    if (activeThsStock) {
        loadAndRenderThsChart(activeThsStock.symbol, activeThsPeriod);
    }
}

function initChatApp() {
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');

    sendBtn.addEventListener('click', handleUserSend);

    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleUserSend();
        }
    });

    const modelSelect = document.getElementById('model-select');
    if (modelSelect) {
        modelSelect.addEventListener('change', async (e) => {
            const val = e.target.value;
            if (val === '__open_settings__' || val === '__fallback__') {
                openSettingsModal();
                if (currentLlmConfig) updateHeaderModelDropdown(currentLlmConfig);
                return;
            }
            try {
                const res = await fetch('/api/config/llm', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ model: val })
                });
                const data = await res.json();
                if (res.ok && data.config) {
                    currentLlmConfig = data.config;
                    updateHeaderModelDropdown(data.config);
                    if (window.PaperTrading && PaperTrading.showToast) {
                        PaperTrading.showToast(`已快速切换至模型: ${val}`, "success");
                    }
                }
            } catch (err) {
                console.error("Change model error:", err);
            }
        });
    }
}

function generateUUID() {
    return 'session-' + Math.random().toString(36).substring(2, 10);
}

function createNewChat() {
    currentSessionId = generateUUID();
    document.getElementById('chat-messages').innerHTML = `
        <div class="message-row ai-row">
            <div class="avatar"><i class="fa-solid fa-robot"></i></div>
            <div class="message-bubble glass-card">
                <div class="bubble-header">AI 智能投研助手</div>
                <div class="bubble-content">
                    已为您开启全新对话！请输入股票名称或代码（如：“帮我分析下 600519 贵州茅台”或“NVDA”）。
                </div>
            </div>
        </div>
    `;
    switchViewMode('chat');
}

function sendPresetMessage(text) {
    switchViewMode('chat');
    document.getElementById('chat-input').value = text;
    handleUserSend();
}

// --------------------------------------------------------------------------
// 视图模式切换 (Chat / Vibe Quant / Shadow Portfolio)
// --------------------------------------------------------------------------
function switchViewMode(mode) {
    const chatMessages = document.getElementById('chat-messages');
    const vibeView = document.getElementById('vibe-quant-view');
    const shadowView = document.getElementById('vibe-shadow-view');
    const inputArea = document.querySelector('.chat-input-area');

    const btnChat = document.getElementById('mode-chat-btn');
    const btnVibe = document.getElementById('mode-vibe-btn');
    const btnShadow = document.getElementById('mode-shadow-btn');

    [btnChat, btnVibe, btnShadow].forEach(b => {
        if (b) {
            b.classList.remove('btn-primary');
            b.classList.add('btn-outline');
        }
    });

    if (mode === 'chat') {
        chatMessages.style.display = 'flex';
        vibeView.style.display = 'none';
        shadowView.style.display = 'none';
        inputArea.style.display = 'flex';
        btnChat.classList.add('btn-primary');
        btnChat.classList.remove('btn-outline');
    } else if (mode === 'vibe') {
        chatMessages.style.display = 'none';
        vibeView.style.display = 'block';
        shadowView.style.display = 'none';
        inputArea.style.display = 'flex';
        btnVibe.classList.add('btn-primary');
        btnVibe.classList.remove('btn-outline');
        if (activeStockData) {
            renderVibeQuantCharts(activeStockData);
        }
    } else if (mode === 'shadow') {
        chatMessages.style.display = 'none';
        vibeView.style.display = 'none';
        shadowView.style.display = 'block';
        inputArea.style.display = 'none';
        btnShadow.classList.add('btn-primary');
        btnShadow.classList.remove('btn-outline');
        loadShadowPortfolioData();
    }
}

// --------------------------------------------------------------------------
// 消息发送与处理
// --------------------------------------------------------------------------
async function handleUserSend() {
    const inputEl = document.getElementById('chat-input');
    const text = inputEl.value.trim();
    if (!text) return;

    inputEl.value = '';
    appendUserMessage(text);

    const typingId = appendTypingIndicator();

    try {
        const res = await fetch('/api/chat/message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text, session_id: currentSessionId })
        });
        const data = await res.json();
        removeTypingIndicator(typingId);

        if (data.type === 'chat_reply') {
            appendAIMessage(data.reply_text);
        } else if (data.type === 'stock_confirmation') {
            pendingStockTarget = {
                symbol: data.symbol,
                market_type: data.market_type,
                name: data.stock_name
            };
            activeStockData = data.stock_card;
            updateQuantDashboardHeader(data.stock_card);
            appendStockConfirmationMessage(data.stock_card, data.prompt_text);
        }
    } catch (e) {
        removeTypingIndicator(typingId);
        appendAIMessage("抱歉，意图解析过程发生错误: " + e);
    }
}

// --------------------------------------------------------------------------
// 消息渲染
// --------------------------------------------------------------------------
function appendUserMessage(text) {
    const container = document.getElementById('chat-messages');
    const row = document.createElement('div');
    row.className = 'message-row user-row';
    row.innerHTML = `
        <div class="avatar"><i class="fa-solid fa-user"></i></div>
        <div class="message-bubble">
            <div class="bubble-content">${escapeHtml(text)}</div>
        </div>
    `;
    container.appendChild(row);
    scrollToBottom();
}

function appendAIMessage(htmlContent) {
    const container = document.getElementById('chat-messages');
    const row = document.createElement('div');
    row.className = 'message-row ai-row';
    const formatted = typeof marked !== 'undefined' ? marked.parse(htmlContent) : htmlContent;
    row.innerHTML = `
        <div class="avatar"><i class="fa-solid fa-robot"></i></div>
        <div class="message-bubble glass-card">
            <div class="bubble-header">AI 智能投研助手</div>
            <div class="bubble-content">${formatted}</div>
        </div>
    `;
    container.appendChild(row);
    scrollToBottom();
}

function appendTypingIndicator() {
    const container = document.getElementById('chat-messages');
    const row = document.createElement('div');
    const id = 'typing-' + Date.now();
    row.id = id;
    row.className = 'message-row ai-row';
    row.innerHTML = `
        <div class="avatar"><i class="fa-solid fa-robot"></i></div>
        <div class="message-bubble glass-card">
            <div class="bubble-content"><i class="fa-solid fa-spinner fa-spin text-cyan"></i> 正在分析意图并计算 Alpha 因子与回测数据...</div>
        </div>
    `;
    container.appendChild(row);
    scrollToBottom();
    return id;
}

function removeTypingIndicator(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

// ==========================================================================
// 用户自选股管理系统 (User Watchlist Manager)
// ==========================================================================
const DEFAULT_WATCHLIST = [
    { symbol: '600519', name: '贵州茅台', desc: 'SH600519 · 消费龙头', icon: 'fa-wine-glass', color: 'text-cyan' },
    { symbol: '300750', name: '宁德时代', desc: 'SZ300750 · 动力电池', icon: 'fa-car-battery', color: 'text-green' },
    { symbol: '002582', name: '好想你', desc: 'SZ002582 · 休闲食品', icon: 'fa-cookie', color: 'text-amber' },
    { symbol: 'NVDA', name: '英伟达 (NVDA)', desc: 'NASDAQ · AI算力', icon: 'fa-microchip', color: 'text-purple' },
    { symbol: 'AAPL', name: '苹果 (AAPL)', desc: 'NASDAQ · 消费电子', icon: 'fa-apple', color: 'text-rose' }
];

function getWatchlist() {
    try {
        const raw = localStorage.getItem('trading_user_watchlist');
        if (raw) {
            const list = JSON.parse(raw);
            if (Array.isArray(list)) return list;
        }
    } catch (e) {}
    return DEFAULT_WATCHLIST;
}

// ==========================================================================
// 全局统一实时行情数据总线与一致性刷新引擎 (Global Unified Live Quote Engine)
// ==========================================================================
const GlobalQuoteBus = {
    quotes: new Map(),
    activeSymbols: new Set(['002582', '600519', '300750']),
    pollTimer: null,

    registerSymbol(symbol) {
        if (!symbol) return;
        this.activeSymbols.add(String(symbol).trim());
    },

    updateQuote(symbol, q) {
        if (!symbol || !q) return;
        const prev = this.quotes.get(symbol) || {};
        const updated = { ...prev, ...q };
        this.quotes.set(symbol, updated);
        if (window.stockCardCache) window.stockCardCache.set(symbol, updated);
        if (window.sentinelQuotesMap) window.sentinelQuotesMap.set(symbol, updated);

        const isUp = (updated.change_pct || 0) >= 0;
        const colorClass = isUp ? 'text-red' : 'text-green';
        const sign = isUp ? '+' : '';
        const priceStr = updated.latest_price !== undefined && updated.latest_price !== null ? `¥${Number(updated.latest_price).toFixed(2)}` : '--';
        const pctStr = updated.change_pct !== undefined && updated.change_pct !== null ? `${sign}${updated.change_pct}%` : '--';

        // 1. 同步刷新侧边栏自选股 (Sidebar Watchlist)
        const cleanSym = String(symbol).replace(/[^A-Za-z0-9]/g, '');
        const sbEl = document.getElementById(`sb-quote-${symbol}`) || document.getElementById(`sb-quote-${cleanSym}`);
        if (sbEl) {
            sbEl.innerHTML = `
                <span class="sb-price ${colorClass}">${priceStr}</span>
                <span class="sb-pct ${colorClass}">${pctStr}</span>
            `;
        }

        // 2. 同步刷新对话框中所有关于该股票的卡片 (Chat Message Stock Cards)
        document.querySelectorAll(`.stock-preview-card[data-symbol="${symbol}"]`).forEach(card => {
            const priceEl = card.querySelector('[data-field="latest_price"]');
            if (priceEl && updated.latest_price !== undefined) {
                priceEl.innerText = priceStr;
                priceEl.className = `latest-price ${colorClass}`;
            }

            const chgEl = card.querySelector('[data-field="change_pct"]');
            if (chgEl && updated.change_pct !== undefined) {
                chgEl.innerText = `${sign}${updated.change_pct}% (${sign}${updated.change_amount || 0})`;
                chgEl.className = `price-change ${colorClass}`;
            }

            const highEl = card.querySelector('[data-field="high"]');
            if (highEl && updated.high) highEl.innerText = `¥${Number(updated.high).toFixed(2)}`;

            const lowEl = card.querySelector('[data-field="low"]');
            if (lowEl && updated.low) lowEl.innerText = `¥${Number(updated.low).toFixed(2)}`;

            const openEl = card.querySelector('[data-field="open"]');
            if (openEl && updated.open) openEl.innerText = `¥${Number(updated.open).toFixed(2)}`;

            const prevCloseEl = card.querySelector('[data-field="prev_close"]');
            if (prevCloseEl && updated.prev_close) prevCloseEl.innerText = `¥${Number(updated.prev_close).toFixed(2)}`;

            const limitUpEl = card.querySelector('[data-field="limit_up"]');
            if (limitUpEl && updated.prev_close) limitUpEl.innerText = `¥${(updated.prev_close * 1.1).toFixed(2)}`;

            const limitDownEl = card.querySelector('[data-field="limit_down"]');
            if (limitDownEl && updated.prev_close) limitDownEl.innerText = `¥${(updated.prev_close * 0.9).toFixed(2)}`;

            const volEl = card.querySelector('[data-field="volume"]');
            if (volEl && updated.volume) volEl.innerText = `${updated.volume}`;

            const turnoverEl = card.querySelector('[data-field="turnover_rate"]');
            if (turnoverEl && updated.turnover_rate) turnoverEl.innerText = `${updated.turnover_rate}`;

            const amountEl = card.querySelector('[data-field="turnover"]');
            if (amountEl && updated.turnover) amountEl.innerText = `${updated.turnover}`;

            const peEl = card.querySelector('[data-field="pe_ttm"]');
            if (peEl && updated.pe_ttm) peEl.innerText = `${updated.pe_ttm}`;

            const pbEl = card.querySelector('[data-field="pb"]');
            if (pbEl && updated.pb) pbEl.innerText = `${updated.pb}`;

            const mvEl = card.querySelector('[data-field="total_mv"]');
            if (mvEl && updated.total_mv) mvEl.innerText = `${updated.total_mv}`;
        });

        // 3. 同步刷新专业走势图弹窗顶部 (Pro Modal)
        if (window.activeThsStock && window.activeThsStock.symbol === symbol) {
            const modalEl = document.getElementById('ths-chart-modal');
            if (modalEl && modalEl.style.display === 'flex') {
                const latestEl = document.getElementById('ths-sub-latest');
                if (latestEl && updated.latest_price) { latestEl.innerText = priceStr; latestEl.className = `val ${colorClass}`; }
                const chgEl = document.getElementById('ths-sub-change');
                if (chgEl && updated.change_amount !== undefined) { chgEl.innerText = `${sign}${updated.change_amount}`; chgEl.className = `val ${colorClass}`; }
                const pctEl = document.getElementById('ths-sub-pct');
                if (pctEl && updated.change_pct !== undefined) { pctEl.innerText = pctStr; pctEl.className = `val ${colorClass}`; }
                const dividerPrice = document.getElementById('ths-divider-price');
                if (dividerPrice && updated.latest_price) dividerPrice.innerText = `现价: ¥${updated.latest_price} (${sign}${updated.change_pct}%)`;
            }
        }

        // 4. 同步无感毫秒级刷新 AI 盯盘面板 (Sentinel Dashboard In-Place Updates)
        if (document.getElementById('sentinel-modal')?.style.display === 'flex') {
            // (a) 刷新左侧监控卡片
            const targetCard = document.querySelector(`.sentinel-target-card[data-symbol="${symbol}"]`);
            if (targetCard) {
                const pEl = targetCard.querySelector('[data-field="price"]');
                if (pEl && updated.latest_price) {
                    pEl.innerText = priceStr;
                    pEl.className = `${colorClass} font-bold`;
                }
                const pctEl = targetCard.querySelector('[data-field="pct"]');
                if (pctEl && updated.change_pct !== undefined) {
                    pctEl.innerText = pctStr;
                    pctEl.className = colorClass;
                }
            }

            // (b) 刷新右侧选定标的量化看板
            if (window.updateSentinelBoardInPlace) {
                updateSentinelBoardInPlace(symbol, updated);
            }
        }
    },

    async pollAllActiveQuotes() {
        const symbolSet = new Set(this.activeSymbols);
        const wl = getWatchlist ? getWatchlist() : [];
        wl.forEach(w => symbolSet.add(w.symbol));
        if (window.sentinelState && window.sentinelState.symbols) {
            window.sentinelState.symbols.forEach(s => symbolSet.add(s));
        }

        const symList = Array.from(symbolSet).filter(Boolean);
        if (symList.length === 0) return;

        try {
            const res = await fetch(`/api/stock/batch_quotes?symbols=${encodeURIComponent(symList.join(','))}&_t=${Date.now()}`);
            if (!res.ok) return;
            const quotes = await res.json();
            if (Array.isArray(quotes)) {
                quotes.forEach(q => {
                    this.updateQuote(q.symbol, q);
                });
            }
        } catch (e) {}
    },

    startPolling(intervalMs = 3000) {
        if (this.pollTimer) clearInterval(this.pollTimer);
        this.pollAllActiveQuotes();
        this.pollTimer = setInterval(() => this.pollAllActiveQuotes(), intervalMs);
    }
};

function startSidebarWatchlistPolling() {
    GlobalQuoteBus.startPolling(3000);
}

async function updateSidebarWatchlistQuotes() {
    GlobalQuoteBus.pollAllActiveQuotes();
}

function saveWatchlist(list) {
    try {
        localStorage.setItem('trading_user_watchlist', JSON.stringify(list));
    } catch (e) {}
    renderSidebarWatchlist();
    updateSidebarWatchlistQuotes();

    // 自动实时联动 AI 盯盘池，确保盯盘标的与自选股 100% 自动对齐
    if (list && Array.isArray(list)) {
        const syms = list.map(item => item.symbol).filter(Boolean);
        sentinelState.symbols = syms;
        const input = document.getElementById('sentinel-symbols-input');
        if (input) input.value = syms.join(', ');
        fetch('/api/sentinel/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ symbols: syms })
        }).catch(() => {});
        renderSentinelTargetList();
    }
}

function isInWatchlist(symbol) {
    if (!symbol) return false;
    const pure = String(symbol).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const list = getWatchlist();
    return list.some(item => {
        const itemPure = String(item.symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return itemPure === pure || (item.name && item.name === symbol);
    });
}

function toggleWatchlist(symbol, name, desc, btnElement) {
    const list = getWatchlist();
    const pure = String(symbol).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const idx = list.findIndex(item => {
        const itemPure = String(item.symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return itemPure === pure;
    });

    if (idx >= 0) {
        // 移除自选
        list.splice(idx, 1);
        saveWatchlist(list);
        if (window.PaperTrading && PaperTrading.showToast) {
            PaperTrading.showToast(`已从自选股速查中移除【${name || symbol}】`, 'success');
        }
        updateWatchlistButtons(symbol, false);
    } else {
        // 添加自选
        list.unshift({
            symbol: symbol,
            name: name || symbol,
            desc: desc || `${symbol} · 关注自选`,
            icon: 'fa-chart-line',
            color: 'text-cyan'
        });
        saveWatchlist(list);
        if (window.PaperTrading && PaperTrading.showToast) {
            PaperTrading.showToast(`已成功将【${name || symbol}】加入自选股速查！`, 'success');
        }
        updateWatchlistButtons(symbol, true);
    }
}

function removeFromWatchlist(symbol) {
    const list = getWatchlist();
    const pure = String(symbol).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const filtered = list.filter(item => {
        const itemPure = String(item.symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return itemPure !== pure;
    });
    saveWatchlist(filtered);
    if (window.PaperTrading && PaperTrading.showToast) {
        PaperTrading.showToast(`已从自选股移除`, 'success');
    }
    updateWatchlistButtons(symbol, false);
}

function updateWatchlistButtons(symbol, isAdded) {
    const pure = String(symbol).toUpperCase().replace(/[^A-Z0-9]/g, '');
    document.querySelectorAll(`[data-fav-symbol]`).forEach(btn => {
        const btnSymbol = String(btn.dataset.favSymbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (btnSymbol === pure) {
            if (isAdded) {
                btn.className = 'btn btn-sm btn-warning';
                btn.innerHTML = '<i class="fa-solid fa-star text-amber"></i> 已在自选';
            } else {
                btn.className = 'btn btn-sm btn-outline';
                btn.innerHTML = '<i class="fa-regular fa-star"></i> 加自选';
            }
        }
    });
    if (activeThsStock) {
        updateModalFavButton(activeThsStock.symbol);
    }
}

function renderSidebarWatchlist() {
    const container = document.getElementById('sidebar-watchlist-list');
    if (!container) return;
    const list = getWatchlist();
    container.innerHTML = '';

    if (list.length === 0) {
        container.innerHTML = '<div style="color: var(--text-muted); font-size: 12px; text-align: center; padding: 25px 10px;">暂无自选股票<br><span style="font-size: 11px;">查询股票时点击【+加自选】添加</span></div>';
        return;
    }

    list.forEach(item => {
        const cleanSym = String(item.symbol).replace(/[^A-Za-z0-9]/g, '');
        const div = document.createElement('div');
        div.className = 'preset-item';
        div.innerHTML = `
            <div class="preset-main-click" onclick="sendPresetMessage('帮我深度分析一下 ${item.symbol} ${item.name} 的行情走势与量化因子')">
                <i class="fa-solid ${item.icon || 'fa-chart-line'} ${item.color || 'text-cyan'} preset-icon"></i>
                <div class="p-info">
                    <span class="p-name">${item.name}</span>
                    <span class="p-code">${item.desc || item.symbol}</span>
                </div>
            </div>
            <div class="preset-right">
                <div class="p-quote" id="sb-quote-${cleanSym}">
                    <span class="sb-price text-muted">--</span>
                    <span class="sb-pct text-muted">--</span>
                </div>
                <button class="btn-remove-fav" onclick="event.stopPropagation(); removeFromWatchlist('${item.symbol}')" title="从自选股移除">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
        `;
        container.appendChild(div);
    });
    updateSidebarWatchlistQuotes();
}

function openAddWatchlistPrompt() {
    const sym = prompt("请输入要添加自选的股票代码或名称（如 600519、002582 或 NVDA）：");
    if (sym && sym.trim()) {
        toggleWatchlist(sym.trim(), sym.trim(), `${sym.trim()} · 用户自选`);
    }
}

// --------------------------------------------------------------------------
// 标准 12 格股票行情卡片渲染 (带加/删自选与模拟交易联动)
// --------------------------------------------------------------------------
function appendStockConfirmationMessage(stock, promptText) {
    const container = document.getElementById('chat-messages');
    const row = document.createElement('div');
    row.className = 'message-row ai-row';

    const isUp = (stock.change_pct || 0) >= 0;
    const colorClass = isUp ? 'text-red' : 'text-green';
    const sign = isUp ? '+' : '';
    const alpha = stock.alpha_factors || { composite_score: 80, grade: 'A' };

    const prev = stock.prev_close || stock.latest_price || 10.0;
    const limitUp = (prev * 1.1).toFixed(2);
    const limitDown = (prev * 0.9).toFixed(2);

    const inFav = isInWatchlist(stock.symbol);
    const favBtnClass = inFav ? 'btn-warning' : 'btn-outline';
    const favIcon = inFav ? '<i class="fa-solid fa-star text-amber"></i>' : '<i class="fa-regular fa-star"></i>';
    const favText = inFav ? '已在自选' : '加自选';

    // 注册标的至全局行情同步总线与一致性引擎
    if (window.GlobalQuoteBus) {
        GlobalQuoteBus.registerSymbol(stock.symbol);
        GlobalQuoteBus.updateQuote(stock.symbol, stock);
    }

    const cardHtml = `
        <div class="stock-preview-card" data-symbol="${stock.symbol}">
            <div class="stock-card-header" style="cursor: pointer;" onclick="openTonghuashunModal('${stock.symbol}', '${stock.name || stock.symbol}', 'minute')" title="点击展开专业分时/K线与筹码峰走势看板">
                <div class="stock-main-info">
                    <span class="stock-name">${stock.name || stock.symbol}</span>
                    <span class="stock-code">${stock.symbol}</span>
                    <span class="status-badge xueqiu-badge">${stock.market_type || 'A股'}</span>
                    <span class="status-badge" style="background: rgba(2, 132, 199, 0.1); color: var(--accent-cyan, #0284c7); font-weight: 700;">
                        <i class="fa-solid fa-chart-candlestick"></i> 评级 ${alpha.grade} (${alpha.composite_score}分)
                    </span>
                </div>
                <div class="stock-price-box">
                    <div class="latest-price ${colorClass}" data-field="latest_price">¥${stock.latest_price !== undefined ? Number(stock.latest_price).toFixed(2) : '--'}</div>
                    <div class="price-change ${colorClass}" data-field="change_pct">${sign}${stock.change_pct}% (${sign}${stock.change_amount || 0})</div>
                </div>
            </div>

            <!-- 12 格金融指标矩阵 (紧凑关联排列) -->
            <div class="xueqiu-metrics-grid">
                <div class="metric-cell"><span class="label">今开</span><span class="value" data-field="open">¥${stock.open || '--'}</span></div>
                <div class="metric-cell"><span class="label">最高</span><span class="value text-red" data-field="high">¥${stock.high || '--'}</span></div>
                <div class="metric-cell"><span class="label">涨停</span><span class="value text-red" data-field="limit_up">¥${limitUp}</span></div>
                <div class="metric-cell"><span class="label">换手</span><span class="value" data-field="turnover_rate">${stock.turnover_rate || '--'}</span></div>
                
                <div class="metric-cell"><span class="label">昨收</span><span class="value" data-field="prev_close">¥${stock.prev_close || '--'}</span></div>
                <div class="metric-cell"><span class="label">最低</span><span class="value text-green" data-field="low">¥${stock.low || '--'}</span></div>
                <div class="metric-cell"><span class="label">跌停</span><span class="value text-green" data-field="limit_down">¥${limitDown}</span></div>
                <div class="metric-cell"><span class="label">量(手)</span><span class="value" data-field="volume">${stock.volume || '--'}</span></div>
                
                <div class="metric-cell"><span class="label">市盈(TTM)</span><span class="value" data-field="pe_ttm">${stock.pe_ttm || '--'}</span></div>
                <div class="metric-cell"><span class="label">市净率</span><span class="value" data-field="pb">${stock.pb || '--'}</span></div>
                <div class="metric-cell"><span class="label">总市值</span><span class="value" data-field="total_mv">${stock.total_mv || '--'}</span></div>
                <div class="metric-cell"><span class="label">成交额</span><span class="value" data-field="turnover">${stock.turnover || '--'}</span></div>
            </div>

            <div class="card-action-bar">
                <button class="btn btn-primary btn-sm" onclick="openTonghuashunModal('${stock.symbol}', '${stock.name || stock.symbol}', 'minute')">
                    <i class="fa-solid fa-chart-line"></i> 📈 展开走势看板 (分时/K线/筹码峰)
                </button>
                <div style="display: flex; gap: 8px;">
                    <button class="btn btn-sm ${favBtnClass}" data-fav-symbol="${stock.symbol}" onclick="toggleWatchlist('${stock.symbol}', '${stock.name || stock.symbol}', '${stock.market_type || 'A股'}', this)" title="添加或移出自选股票速查">
                        ${favIcon} <span>${favText}</span>
                    </button>
                    <button class="btn btn-outline btn-sm" onclick="quickShadowBuy('${stock.symbol}', '${stock.name}', ${stock.latest_price})">
                        <i class="fa-solid fa-cart-plus text-amber"></i> 模拟买入
                    </button>
                    <button class="btn btn-outline btn-sm" onclick="confirmStartDeepAnalysis('${stock.symbol}', '${stock.market_type}')">
                        <i class="fa-solid fa-bolt text-cyan"></i> 启动 AI 投研
                    </button>
                </div>
            </div>
        </div>
    `;

    row.innerHTML = `
        <div class="avatar"><i class="fa-solid fa-robot"></i></div>
        <div class="message-bubble glass-card" style="width: 100%;">
            <div class="bubble-header"><i class="fa-solid fa-robot"></i> AI 智能投研助手</div>
            <div class="bubble-content">${promptText || `已为您获取到 **【${stock.name || stock.symbol} (${stock.symbol})】** 的最新行情与基本面数据，请问是否启动多智能体深度投研分析流程（技术面、基本面、舆情面、风控审查与选股评级）？`}</div>
            ${cardHtml}
        </div>
    `;

    container.appendChild(row);
    scrollToBottom();

    // ⚡ 性能加速：卡片一经呈现，立刻在内存缓存该股票并在后台静默预取走势数据，点击时达到 0 延迟秒开
    if (stock && stock.symbol) {
        if (!window.stockCardCache) window.stockCardCache = new Map();
        window.stockCardCache.set(stock.symbol, stock);
        prefetchStockDataOnCardRender(stock);
    }
}

// --------------------------------------------------------------------------
// 启动多智能体图推演 (SSE Stream)
// --------------------------------------------------------------------------
async function confirmStartDeepAnalysis(symbol, marketType) {
    const container = document.getElementById('chat-messages');
    const flowRow = document.createElement('div');
    flowRow.className = 'message-row ai-row';
    const flowBoxId = 'flow-' + Date.now();

    flowRow.innerHTML = `
        <div class="avatar"><i class="fa-solid fa-robot"></i></div>
        <div class="message-bubble glass-card" style="width: 100%;">
            <div class="bubble-header"><i class="fa-solid fa-diagram-project text-cyan"></i> LangGraph 多智能体推演工作流 [${symbol}]</div>
            <div class="flow-steps-container" id="${flowBoxId}">
                <div class="agent-step-item pending" id="${flowBoxId}-step-init">
                    <div class="step-title"><i class="fa-solid fa-circle-notch fa-spin text-cyan"></i> 初始化推演环境与全局状态 (AgentState)...</div>
                </div>
            </div>
            <div class="final-report-container mt-16" id="${flowBoxId}-final-report" style="display: none;"></div>
        </div>
    `;

    container.appendChild(flowRow);
    scrollToBottom();

    try {
        const response = await fetch('/api/chat/start_deep_analysis', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                symbol: symbol,
                market_type: marketType || 'A股',
                session_id: currentSessionId
            })
        });

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n\n');
            buffer = lines.pop();

            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const jsonStr = line.replace('data: ', '').trim();
                    if (!jsonStr) continue;
                    try {
                        const event = JSON.parse(jsonStr);
                        handleGraphEvent(event, flowBoxId);
                    } catch (e) {
                        console.error("SSE parse error", e);
                    }
                }
            }
        }
    } catch (err) {
        console.error(err);
    }
}

function handleGraphEvent(event, boxId) {
    const container = document.getElementById(boxId);
    if (!container) return;

    if (event.type === 'node_complete') {
        const nodeName = event.node;
        const update = event.update;
        const stepEl = document.createElement('div');

        let nodeTitle = nodeName;
        let contentText = "";
        let isParallel = false;
        let isBull = false;
        let isBear = false;

        if (nodeName === 'data_fetcher') {
            nodeTitle = "数据采集专家 (Data Fetcher)";
            contentText = "成功获取实时行情、估值指标矩阵与近30日K线序列。";
        } else if (nodeName === 'technical_analyst') {
            nodeTitle = "技术面分析师 (Technical Analyst)";
            contentText = update.technical_analysis || "";
            isParallel = true;
        } else if (nodeName === 'fundamental_analyst') {
            nodeTitle = "基本面分析师 (Fundamental Analyst)";
            contentText = update.fundamental_analysis || "";
            isParallel = true;
        } else if (nodeName === 'sentiment_analyst') {
            nodeTitle = "舆情面分析师 (Sentiment Analyst)";
            contentText = update.sentiment_analysis || "";
            isParallel = true;
        } else if (nodeName === 'bull_analyst') {
            nodeTitle = "🐂 多方分析师 (Bull Analyst · 做多立论与催化剂)";
            contentText = update.bull_analysis || "";
            isBull = true;
            isParallel = true;
        } else if (nodeName === 'bear_analyst') {
            nodeTitle = "🐻 空方分析师 (Bear Analyst · 做空审查与下行风险)";
            contentText = update.bear_analysis || "";
            isBear = true;
            isParallel = true;
        } else if (nodeName === 'risk_manager') {
            nodeTitle = "🛡️ 首席风控官 (Risk Manager · 多空裁决与止损约束)";
            contentText = update.risk_assessment || "";
        } else if (nodeName === 'portfolio_manager') {
            nodeTitle = "🎯 投资总监终审 (Portfolio Manager · 投委会决议)";
            contentText = update.final_recommendation || "";
        }

        stepEl.className = 'agent-step-item' + (isBull ? ' bull-card' : '') + (isBear ? ' bear-card' : '');

        // 如果是中途分析师步骤，在生成新步骤时将已完成的前置步骤默认折叠以保持界面清爽
        if (nodeName !== 'portfolio_manager') {
            const prevSteps = container.querySelectorAll('.agent-step-item');
            prevSteps.forEach(s => s.classList.add('collapsed'));
        }

        const parsedContent = (typeof marked !== 'undefined' && contentText) ? marked.parse(contentText) : contentText;

        stepEl.innerHTML = `
            <div class="agent-step-header" onclick="this.parentElement.classList.toggle('collapsed')">
                <div class="title-left">
                    <i class="fa-solid fa-circle-check text-green"></i>
                    <strong>${nodeTitle}</strong>
                </div>
                <div class="badges-right">
                    ${isBull ? '<span class="agent-debate-tag bull"><i class="fa-solid fa-arrow-trend-up"></i> 多方立论</span>' : ''}
                    ${isBear ? '<span class="agent-debate-tag bear"><i class="fa-solid fa-arrow-trend-down"></i> 空方挑刺</span>' : ''}
                    ${isParallel ? '<span class="agent-parallel-tag"><i class="fa-solid fa-bolt"></i> 并发完成</span>' : ''}
                    <span class="agent-status-tag">推演完成</span>
                    <i class="fa-solid fa-chevron-down agent-toggle-icon"></i>
                </div>
            </div>
            <div class="agent-step-body">${parsedContent}</div>
        `;
        container.appendChild(stepEl);
        scrollToBottom();
    } else if (event.type === 'completed') {
        const finalReportEl = document.getElementById(`${boxId}-final-report`);
        if (finalReportEl && event.final_state && event.final_state.final_recommendation) {
            const rawRec = event.final_state.final_recommendation;
            
            // 智能提取核心评级、得分与仓位
            let rating = "逢低买入";
            let score = "85分";
            let position = "10%";
            
            if (rawRec.includes("强力推荐")) rating = "强力买入";
            else if (rawRec.includes("逢低买入")) rating = "逢低买入";
            else if (rawRec.includes("观望")) rating = "观望/谨慎";
            else if (rawRec.includes("减持") || rawRec.includes("卖出")) rating = "减持卖出";

            const scoreMatch = rawRec.match(/综合得分[：:\s]*(\d+)/);
            if (scoreMatch) score = `${scoreMatch[1]}分`;

            const posMatch = rawRec.match(/仓位[：:\s]*(\d+[%％])/);
            if (posMatch) position = posMatch[1];

            finalReportEl.style.display = 'block';
            finalReportEl.innerHTML = `
                <div class="final-report-card">
                    <div class="report-header-banner">
                        <div class="report-header-title">
                            <i class="fa-solid fa-chart-line text-cyan" style="font-size: 20px;"></i>
                            <h3>【AI 选股投研总决选】全景诊断分析报告</h3>
                        </div>
                        <div class="report-header-pills">
                            <span class="report-pill pill-rating"><i class="fa-solid fa-tag"></i> ${rating}</span>
                            <span class="report-pill pill-score"><i class="fa-solid fa-star"></i> ${score}</span>
                            <span class="report-pill pill-pos"><i class="fa-solid fa-chart-pie"></i> 仓位 ${position}</span>
                        </div>
                    </div>
                    <div class="report-content-markdown">
                        ${typeof marked !== 'undefined' ? marked.parse(rawRec) : rawRec}
                    </div>
                </div>
            `;
            scrollToBottom();
        }
    }
}

function switchViewMode(mode) {
    const chatView = document.getElementById('chat-messages');
    const inputArea = document.querySelector('.chat-input-area');
    const vibeView = document.getElementById('vibe-quant-view');
    const shadowView = document.getElementById('vibe-shadow-view');

    const btnChat = document.getElementById('mode-chat-btn');
    const btnVibe = document.getElementById('mode-vibe-btn');
    const btnShadow = document.getElementById('mode-shadow-btn');

    [btnChat, btnVibe, btnShadow].forEach(b => {
        if (b) {
            b.classList.remove('btn-primary');
            b.classList.add('btn-outline');
        }
    });

    if (chatView) chatView.style.display = 'none';
    if (inputArea) inputArea.style.display = 'none';
    if (vibeView) vibeView.style.display = 'none';
    if (shadowView) shadowView.style.display = 'none';

    if (mode === 'chat') {
        if (btnChat) { btnChat.classList.add('btn-primary'); btnChat.classList.remove('btn-outline'); }
        if (chatView) chatView.style.display = 'flex';
        if (inputArea) inputArea.style.display = 'block';
    } else if (mode === 'vibe') {
        if (btnVibe) { btnVibe.classList.add('btn-primary'); btnVibe.classList.remove('btn-outline'); }
        if (vibeView) vibeView.style.display = 'block';
    } else if (mode === 'shadow') {
        if (btnShadow) { btnShadow.classList.add('btn-primary'); btnShadow.classList.remove('btn-outline'); }
        if (shadowView) shadowView.style.display = 'block';
        if (window.PaperTrading) {
            PaperTrading.loadPaperTradingOverview();
        }
    }
}

// --------------------------------------------------------------------------
// Vibe 量化工作台数据看板渲染 (Charts & Metrics)
// --------------------------------------------------------------------------
async function loadStockToQuantDashboard(symbol, name) {
    try {
        const res = await fetch('/api/chat/message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: symbol })
        });
        const data = await res.json();
        if (data.stock_card) {
            activeStockData = data.stock_card;
            updateQuantDashboardHeader(data.stock_card);
            renderVibeQuantCharts(data.stock_card);
        }
    } catch (e) {
        console.error(e);
    }
}

function updateQuantDashboardHeader(stock) {
    document.getElementById('vibe-active-name').innerText = stock.name || stock.symbol;
    document.getElementById('vibe-active-code').innerText = stock.symbol;
    const isUp = (stock.change_pct || 0) >= 0;
    const colorClass = isUp ? 'text-red' : 'text-green';
    const sign = isUp ? '+' : '';

    const priceEl = document.getElementById('vibe-active-price');
    const pctEl = document.getElementById('vibe-active-pct');
    priceEl.innerText = `¥${stock.latest_price}`;
    priceEl.className = `v-price ${colorClass}`;
    pctEl.innerText = `${sign}${stock.change_pct}%`;
    pctEl.className = `v-pct ${colorClass}`;

    document.getElementById('vibe-stock-symbol-tag').innerText = `${stock.symbol} ${stock.name || ''}`;

    document.getElementById('vibe-qs-pe').innerText = stock.pe_ttm || '--';
    document.getElementById('vibe-qs-pb').innerText = stock.pb || '--';
    document.getElementById('vibe-qs-mv').innerText = stock.total_mv || '--';
    document.getElementById('vibe-qs-to').innerText = stock.turnover_rate || '--';

    const alpha = stock.alpha_factors || { momentum: 80, valuation: 75, quality: 90, sentiment: 68, composite_score: 85, grade: 'A' };
    document.getElementById('vibe-composite-grade').innerText = `综合评分: ${alpha.composite_score} (Grade ${alpha.grade})`;
    document.getElementById('score-momentum').innerText = alpha.momentum;
    document.getElementById('bar-momentum').style.width = `${alpha.momentum}%`;
    document.getElementById('score-valuation').innerText = alpha.valuation;
    document.getElementById('bar-valuation').style.width = `${alpha.valuation}%`;
    document.getElementById('score-quality').innerText = alpha.quality;
    document.getElementById('bar-quality').style.width = `${alpha.quality}%`;
    document.getElementById('score-sentiment').innerText = alpha.sentiment;
    document.getElementById('bar-sentiment').style.width = `${alpha.sentiment}%`;

    const bt = stock.backtest_metrics || { total_return: 24.5, win_rate: 72.0, sharpe_ratio: 2.15, max_drawdown: -6.4 };
    const btReturnEl = document.getElementById('bt-total-return');
    btReturnEl.innerText = `+${bt.total_return}%`;
    btReturnEl.className = `b-val ${bt.total_return >= 0 ? 'text-red' : 'text-green'}`;

    document.getElementById('bt-win-rate').innerText = `${bt.win_rate}%`;
    document.getElementById('bt-sharpe').innerText = bt.sharpe_ratio;

    const btDdEl = document.getElementById('bt-max-dd');
    btDdEl.innerText = `${bt.max_drawdown}%`;
    btDdEl.className = 'b-val text-green';
}

function renderVibeQuantCharts(stock) {
    const kline = stock.kline_chart_data || {
        dates: ["08-10","08-11","08-12","08-13","08-14","08-15","08-18","08-19","08-20","08-21","08-22","08-25"],
        closes: [1410, 1415, 1408, 1420, 1435, 1428, 1440, 1450, 1438, 1430, 1445, 1436.5],
        ma5: [1410, 1412, 1411, 1413, 1417, 1421, 1427, 1435, 1438, 1440, 1442, 1440]
    };

    // 1. K 线与 MA 图表
    const ctxStock = document.getElementById('vibeStockChart');
    if (ctxStock) {
        if (stockChartInstance) stockChartInstance.destroy();
        stockChartInstance = new Chart(ctxStock, {
            type: 'line',
            data: {
                labels: kline.dates,
                datasets: [
                    {
                        label: '收盘价',
                        data: kline.closes,
                        borderColor: '#06b6d4',
                        backgroundColor: 'rgba(6, 182, 212, 0.1)',
                        fill: true,
                        tension: 0.3
                    },
                    {
                        label: 'MA5 均线',
                        data: kline.ma5,
                        borderColor: '#f59e0b',
                        borderDash: [4, 4],
                        tension: 0.3
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#94a3b8' } } },
                scales: {
                    x: { ticks: { color: '#64748b' }, grid: { color: 'rgba(255,255,255,0.04)' } },
                    y: { ticks: { color: '#64748b' }, grid: { color: 'rgba(255,255,255,0.04)' } }
                }
            }
        });
    }

    // 2. Alpha 因子雷达图
    const ctxRadar = document.getElementById('vibeRadarChart');
    if (ctxRadar) {
        const alpha = stock.alpha_factors || { momentum: 82, valuation: 75, quality: 90, sentiment: 68 };
        if (radarChartInstance) radarChartInstance.destroy();
        radarChartInstance = new Chart(ctxRadar, {
            type: 'radar',
            data: {
                labels: ['动量', '估值', '质量', '成长', '情绪'],
                datasets: [{
                    label: 'Alpha 因子分布',
                    data: [alpha.momentum, alpha.valuation, alpha.quality, 85, alpha.sentiment],
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.25)',
                    pointBackgroundColor: '#8b5cf6'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    r: {
                        angleLines: { color: 'rgba(255, 255, 255, 0.1)' },
                        grid: { color: 'rgba(255, 255, 255, 0.08)' },
                        pointLabels: { color: '#94a3b8', font: { size: 11 } },
                        ticks: { display: false, min: 0, max: 100 }
                    }
                }
            }
        });
    }

    // 3. PnL 回测曲线
    const ctxPnl = document.getElementById('vibePnlChart');
    if (ctxPnl) {
        const bt = stock.backtest_metrics || { pnl_series: [100, 101.5, 103, 102.8, 105, 107, 109.5, 108, 112, 115, 118, 124.5] };
        if (pnlChartInstance) pnlChartInstance.destroy();
        pnlChartInstance = new Chart(ctxPnl, {
            type: 'line',
            data: {
                labels: Array.from({ length: (bt.pnl_series || []).length }, (_, i) => `T+${i + 1}`),
                datasets: [{
                    label: '累计 PnL 收益走势 (基准 100)',
                    data: bt.pnl_series || [100, 105, 110, 120],
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    fill: true,
                    tension: 0.3
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#94a3b8' } } },
                scales: {
                    x: { ticks: { color: '#64748b' }, grid: { display: false } },
                    y: { ticks: { color: '#64748b' }, grid: { color: 'rgba(255,255,255,0.04)' } }
                }
            }
        });
    }
}

function viewInQuantTerminal(symbol, name) {
    loadStockToQuantDashboard(symbol, name);
    switchViewMode('vibe');
}

function launchAnalysisForActive() {
    if (activeStockData) {
        switchViewMode('chat');
        confirmStartDeepAnalysis(activeStockData.symbol, activeStockData.market_type);
    }
}

// --------------------------------------------------------------------------
// 模拟交易与持仓管理委托器 (Delegated to PaperTrading Module)
// --------------------------------------------------------------------------
function loadShadowPortfolioData() {
    if (window.PaperTrading) {
        PaperTrading.loadPaperTradingOverview();
    }
}

function quickShadowBuy(symbol, name, price) {
    if (window.PaperTrading) {
        PaperTrading.openTradeModal(symbol, name, 'BUY', price);
    }
}

// --------------------------------------------------------------------------
// MCP 协议插件中心 Modal
// --------------------------------------------------------------------------
async function openMcpModal() {
    document.getElementById('mcp-modal').style.display = 'flex';
    try {
        const res = await fetch('/api/mcp/info');
        const data = await res.json();
        document.getElementById('mcp-config-code').innerText = JSON.stringify(data.claude_desktop_config, null, 2);
    } catch (e) {
        document.getElementById('mcp-config-code').innerText = "获取 MCP 配置失败";
    }
}

function closeMcpModal() {
    document.getElementById('mcp-modal').style.display = 'none';
}

function copyMcpConfig() {
    const text = document.getElementById('mcp-config-code').innerText;
    navigator.clipboard.writeText(text).then(() => {
        alert("MCP 客户端配置 JSON 已成功复制到剪贴板！可直接粘贴至 Cursor / Claude Desktop 配置文件中。");
    });
}

// --------------------------------------------------------------------------
// 多元化大语言模型配置与连通性管理 (Diverse LLM Multi-Provider Manager)
// --------------------------------------------------------------------------
const DEFAULT_LLM_PRESETS = {
    "qwen": {
        "name": "通义千问 (阿里云百炼 / Qwen)",
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "models": ["qwen-max", "qwen-plus", "qwen-turbo", "qwen2.5-72b-instruct", "qwen2.5-14b-instruct"],
        "default_model": "qwen-max",
        "key_placeholder": "sk-xxxxxxxxxxxxxxxxxxxxxxxx (DASHSCOPE_API_KEY)",
        "doc_url": "https://bailian.console.aliyun.com/"
    },
    "deepseek": {
        "name": "DeepSeek (深度求索)",
        "base_url": "https://api.deepseek.com/v1",
        "models": ["deepseek-chat", "deepseek-reasoner"],
        "default_model": "deepseek-chat",
        "key_placeholder": "sk-xxxxxxxxxxxxxxxxxxxxxxxx (DeepSeek API Key)",
        "doc_url": "https://platform.deepseek.com/"
    },
    "openai": {
        "name": "OpenAI (GPT-4o / GPT-4)",
        "base_url": "https://api.openai.com/v1",
        "models": ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "o1-mini", "gpt-3.5-turbo"],
        "default_model": "gpt-4o-mini",
        "key_placeholder": "sk-xxxxxxxxxxxxxxxxxxxxxxxx (OpenAI API Key)",
        "doc_url": "https://platform.openai.com/"
    },
    "zhipu": {
        "name": "智谱 AI (GLM-4 / BigModel)",
        "base_url": "https://open.bigmodel.cn/api/paas/v4",
        "models": ["glm-4-plus", "glm-4-flash", "glm-4", "glm-4-air"],
        "default_model": "glm-4-flash",
        "key_placeholder": "xxxxxxxx.xxxxxxxx (智谱 API Key)",
        "doc_url": "https://open.bigmodel.cn/"
    },
    "moonshot": {
        "name": "月之暗面 (Moonshot / Kimi)",
        "base_url": "https://api.moonshot.cn/v1",
        "models": ["moonshot-v1-8k", "moonshot-v1-32k", "moonshot-v1-128k"],
        "default_model": "moonshot-v1-8k",
        "key_placeholder": "sk-xxxxxxxxxxxxxxxxxxxxxxxx (Moonshot API Key)",
        "doc_url": "https://platform.moonshot.cn/"
    },
    "baidu": {
        "name": "百度千帆文心 (ERNIE)",
        "base_url": "https://qianfan.baidubce.com/v2",
        "models": ["ernie-4.0-turbo-8k", "ernie-speed-128k", "ernie-lite-8k"],
        "default_model": "ernie-speed-128k",
        "key_placeholder": "bce-v3/ALTAK-xxxxxx (千帆 API Key)",
        "doc_url": "https://console.bce.baidu.com/qianfan/"
    },
    "ollama": {
        "name": "Ollama 本地模型 (离线免费 · 免Key)",
        "base_url": "http://localhost:11434/v1",
        "models": ["qwen2.5:7b", "deepseek-r1:8b", "llama3.1:8b", "qwen2.5:14b", "mistral:7b"],
        "default_model": "qwen2.5:7b",
        "key_placeholder": "本地模型免 API Key (保持 ollama 服务运行即可)",
        "doc_url": "https://ollama.com/"
    },
    "custom": {
        "name": "自定义 OpenAI-Compatible API",
        "base_url": "",
        "models": [],
        "default_model": "",
        "key_placeholder": "自定义端点 API Key (若无需鉴权可留空)",
        "doc_url": ""
    }
};

let currentLlmConfig = null;
let cachedLlmPresets = DEFAULT_LLM_PRESETS;
window.llmPresets = DEFAULT_LLM_PRESETS;

async function loadConfig() {
    try {
        const res = await fetch('/api/config/llm');
        if (!res.ok) return;
        const data = await res.json();
        currentLlmConfig = data;
        if (data.presets && Object.keys(data.presets).length > 0) {
            cachedLlmPresets = data.presets;
            window.llmPresets = data.presets;
        }

        updateHeaderModelDropdown(data);
    } catch (e) {
        console.error("Load LLM config error:", e);
    }
}

function updateHeaderModelDropdown(cfg) {
    const select = document.getElementById('model-select');
    if (!select) return;

    select.innerHTML = '';
    const presets = cachedLlmPresets || DEFAULT_LLM_PRESETS;
    const provider = cfg.provider || 'qwen';
    const preset = presets[provider] || {};
    const pShortName = preset.name ? preset.name.split(' ')[0] : provider;

    if (cfg.is_quant_fallback || (!cfg.has_api_key && provider !== 'ollama')) {
        const opt1 = document.createElement('option');
        opt1.value = '__fallback__';
        opt1.innerText = '💡 内置量化规则引擎 (免Key)';
        opt1.selected = true;
        select.appendChild(opt1);

        const opt2 = document.createElement('option');
        opt2.value = '__open_settings__';
        opt2.innerText = '⚙️ 配置大模型 API 密钥...';
        select.appendChild(opt2);
        return;
    }

    const models = preset.models || [];
    models.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.innerText = `${pShortName} ${m}`;
        if (m === cfg.model) opt.selected = true;
        select.appendChild(opt);
    });

    if (cfg.model && !models.includes(cfg.model)) {
        const opt = document.createElement('option');
        opt.value = cfg.model;
        opt.innerText = `${pShortName} ${cfg.model}`;
        opt.selected = true;
        select.appendChild(opt);
    }

    const optSettings = document.createElement('option');
    optSettings.value = '__open_settings__';
    optSettings.innerText = '⚙️ 切换厂商 / 密钥设置...';
    select.appendChild(optSettings);
}

function openSettingsModal() {
    const modal = document.getElementById('settings-modal');
    if (!modal) return;
    modal.style.display = 'flex';

    if (!currentLlmConfig) {
        currentLlmConfig = {
            provider: "qwen",
            model: "qwen-max",
            base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1",
            api_key: "",
            has_api_key: false
        };
    }
    populateLlmSettingsUI(currentLlmConfig);

    loadConfig().then(() => {
        if (currentLlmConfig) populateLlmSettingsUI(currentLlmConfig);
    });
}

function closeSettingsModal() {
    const modal = document.getElementById('settings-modal');
    if (modal) modal.style.display = 'none';
    const resBox = document.getElementById('llm-test-result-box');
    if (resBox) resBox.style.display = 'none';
}

function populateLlmSettingsUI(cfg) {
    const providerSelect = document.getElementById('llm-provider-select');
    const modelInput = document.getElementById('llm-model-input');
    const apiKeyInput = document.getElementById('llm-apikey-input');
    const baseUrlInput = document.getElementById('llm-baseurl-input');
    const hint = document.getElementById('llm-key-status-hint');

    const provider = cfg.provider || 'qwen';
    if (providerSelect) {
        providerSelect.value = provider;
    }
    if (modelInput && cfg.model) {
        modelInput.value = cfg.model;
    }
    if (apiKeyInput && cfg.api_key !== undefined) {
        apiKeyInput.value = cfg.api_key;
    }
    if (baseUrlInput && cfg.base_url !== undefined) {
        baseUrlInput.value = cfg.base_url;
    }

    if (hint) {
        if (provider === 'ollama') {
            hint.innerText = "本地离线模型无需 Key";
            hint.style.color = "#0284c7";
        } else if (cfg.has_api_key || (apiKeyInput && apiKeyInput.value.trim())) {
            hint.innerText = "● 已配置密钥";
            hint.style.color = "#10b981";
        } else {
            hint.innerText = "○ 未填写 (将使用量化规则引擎)";
            hint.style.color = "#f59e0b";
        }
    }

    refreshModelPresetDropdown(provider, cfg.model);
    updateProviderDocLink(provider);
}

function onLlmProviderChange() {
    const providerSelect = document.getElementById('llm-provider-select');
    if (!providerSelect) return;
    const provider = providerSelect.value;
    const presets = cachedLlmPresets || DEFAULT_LLM_PRESETS;
    const preset = presets[provider] || {};

    const baseUrlInput = document.getElementById('llm-baseurl-input');
    const apiKeyInput = document.getElementById('llm-apikey-input');
    const modelInput = document.getElementById('llm-model-input');
    const hint = document.getElementById('llm-key-status-hint');

    if (baseUrlInput && preset.base_url !== undefined) {
        baseUrlInput.value = preset.base_url;
    }
    if (apiKeyInput) {
        apiKeyInput.placeholder = preset.key_placeholder || "请输入 API Key";
        if (provider === 'ollama') {
            apiKeyInput.value = '';
            if (hint) {
                hint.innerText = "本地离线模型无需 Key";
                hint.style.color = "#0284c7";
            }
        } else {
            if (hint) {
                hint.innerText = apiKeyInput.value ? "● 已填写" : "○ 未填写";
                hint.style.color = apiKeyInput.value ? "#10b981" : "#f59e0b";
            }
        }
    }

    const defaultModel = preset.default_model || (preset.models && preset.models[0]) || '';
    if (modelInput) {
        modelInput.value = defaultModel;
    }

    refreshModelPresetDropdown(provider, defaultModel);
    updateProviderDocLink(provider);
}

function refreshModelPresetDropdown(provider, currentModel) {
    const presetSelect = document.getElementById('llm-model-preset-select');
    if (!presetSelect) return;
    const presets = cachedLlmPresets || DEFAULT_LLM_PRESETS;
    const preset = presets[provider] || {};
    const models = preset.models || [];

    presetSelect.innerHTML = '';
    if (models.length === 0) {
        const opt = document.createElement('option');
        opt.value = currentModel || '';
        opt.innerText = "自定义模型输入";
        presetSelect.appendChild(opt);
        return;
    }

    models.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.innerText = m;
        if (m === currentModel) opt.selected = true;
        presetSelect.appendChild(opt);
    });

    if (currentModel && !models.includes(currentModel)) {
        const opt = document.createElement('option');
        opt.value = currentModel;
        opt.innerText = `${currentModel} (自定义)`;
        opt.selected = true;
        presetSelect.appendChild(opt);
    }
}

function onLlmModelPresetChange() {
    const presetSelect = document.getElementById('llm-model-preset-select');
    const modelInput = document.getElementById('llm-model-input');
    if (presetSelect && modelInput) {
        modelInput.value = presetSelect.value;
    }
}

function updateProviderDocLink(provider) {
    const link = document.getElementById('llm-provider-doc-link');
    if (!link) return;
    const presets = cachedLlmPresets || window.llmPresets || {};
    const preset = presets[provider] || {};
    if (preset.doc_url) {
        link.href = preset.doc_url;
        link.style.display = 'inline-flex';
    } else {
        link.style.display = 'none';
    }
}

function toggleApiKeyVisibility() {
    const input = document.getElementById('llm-apikey-input');
    const icon = document.getElementById('llm-key-eye-icon');
    if (!input || !icon) return;

    if (input.type === 'password') {
        input.type = 'text';
        icon.className = 'fa-solid fa-eye-slash';
    } else {
        input.type = 'password';
        icon.className = 'fa-solid fa-eye';
    }
}

async function testLlmConnection() {
    const btn = document.getElementById('btn-test-llm');
    const resBox = document.getElementById('llm-test-result-box');
    const provider = document.getElementById('llm-provider-select').value;
    const model = document.getElementById('llm-model-input').value.trim();
    const apiKey = document.getElementById('llm-apikey-input').value.trim();
    const baseUrl = document.getElementById('llm-baseurl-input').value.trim();

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 连通性测试中...';
    }
    if (resBox) {
        resBox.style.display = 'block';
        resBox.style.background = 'rgba(2, 132, 199, 0.1)';
        resBox.style.border = '1px solid rgba(2, 132, 199, 0.3)';
        resBox.style.color = 'var(--text-main)';
        resBox.innerHTML = '<i class="fa-solid fa-radar fa-spin-pulse text-cyan"></i> 正在向大模型 API 发送握手请求...';
    }

    try {
        const res = await fetch('/api/config/llm_test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider,
                model,
                api_key: apiKey,
                base_url: baseUrl
            })
        });
        const data = await res.json();
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-bolt-lightning text-amber"></i> 测试连通性';
        }

        if (data.status === 'success') {
            resBox.style.background = 'rgba(16, 185, 129, 0.12)';
            resBox.style.border = '1px solid rgba(16, 185, 129, 0.4)';
            resBox.style.color = '#10b981';
            resBox.innerHTML = `<strong><i class="fa-solid fa-circle-check"></i> ${data.message}</strong><div style="font-size: 11px; margin-top: 3px; color: var(--text-muted);">响应样例如下: "${escapeHtml(data.sample_reply || '')}"</div>`;
        } else if (data.status === 'warning') {
            resBox.style.background = 'rgba(245, 158, 11, 0.12)';
            resBox.style.border = '1px solid rgba(245, 158, 11, 0.4)';
            resBox.style.color = '#f59e0b';
            resBox.innerHTML = `<strong><i class="fa-solid fa-triangle-exclamation"></i> ${data.message}</strong>`;
        } else {
            resBox.style.background = 'rgba(239, 68, 68, 0.12)';
            resBox.style.border = '1px solid rgba(239, 68, 68, 0.4)';
            resBox.style.color = '#ef4444';
            resBox.innerHTML = `<strong><i class="fa-solid fa-circle-xmark"></i> ${data.message}</strong><div style="font-size: 11px; margin-top: 3px; color: var(--text-muted);">${escapeHtml(data.error_detail || '')}</div>`;
        }
    } catch (e) {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-bolt-lightning text-amber"></i> 测试连通性';
        }
        if (resBox) {
            resBox.style.background = 'rgba(239, 68, 68, 0.12)';
            resBox.style.border = '1px solid rgba(239, 68, 68, 0.4)';
            resBox.style.color = '#ef4444';
            resBox.innerHTML = `<strong><i class="fa-solid fa-circle-xmark"></i> 请求异常:</strong> ${e}`;
        }
    }
}

async function saveLlmConfig() {
    const provider = document.getElementById('llm-provider-select').value;
    const model = document.getElementById('llm-model-input').value.trim();
    const apiKey = document.getElementById('llm-apikey-input').value.trim();
    const baseUrl = document.getElementById('llm-baseurl-input').value.trim();

    try {
        const res = await fetch('/api/config/llm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider,
                model,
                api_key: apiKey,
                base_url: baseUrl
            })
        });
        const data = await res.json();
        if (res.ok) {
            currentLlmConfig = data.config;
            updateHeaderModelDropdown(data.config);
            closeSettingsModal();
            if (window.PaperTrading && PaperTrading.showToast) {
                PaperTrading.showToast("大模型与 API 密钥配置已热生效！", "success");
            } else {
                alert("大模型与 API 密钥配置已热生效！");
            }
        } else {
            alert("保存配置失败: " + JSON.stringify(data));
        }
    } catch (e) {
        alert("保存配置异常: " + e);
    }
}

// 兼容旧版调用
function saveSettings() {
    saveLlmConfig();
}

function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function scrollToBottom() {
    const container = document.getElementById('chat-messages');
    container.scrollTop = container.scrollHeight;
}

// ==============================================================================
// 专业行情走势与筹码峰引擎 (Pro Chart & CYQ Chip Engine)
// ==============================================================================
let thsMainChartInstance = null;
let thsVolChartInstance = null;
let thsMacdChartInstance = null;
let thsChipsChartInstance = null;

let activeThsStock = null;
let activeThsPeriod = 'minute';
let rawThsChartData = null;

// 前端内存高速缓存 (多周期毫秒级即时切换)
const thsChartMemoryCache = new Map();

// K 线时间轴可视缩放与平移窗口状态
let klineZoomState = {
    startIdx: 0,
    endIdx: 60,
    totalBars: 60,
    zoomLevel: 1.0 // 1.0 默认, >1.0 放大, <1.0 缩小
};

// 实时看盘自动轮询定时器
let thsRealtimePollTimer = null;

// 当前标的历史模拟交易流水 (用于绘制买卖点 B/S 气泡与复盘看板)
let activeStockTransactions = [];

// 买卖点 [B] / [S] 标记绘制插件 (高精度对齐分时图与K线柱)
const thsTradePointsPlugin = {
    id: 'thsTradePointsPlugin',
    afterDraw(chart) {
        if (!activeStockTransactions || activeStockTransactions.length === 0) return;
        const { ctx, scales: { x, y } } = chart;
        if (!x || !y) return;

        const labels = chart.data.labels || [];
        if (!labels || labels.length === 0) return;

        ctx.save();

        activeStockTransactions.forEach(tx => {
            const isBuy = (tx.side || '').toUpperCase() === 'BUY';
            const price = Number(tx.price);
            if (isNaN(price) || price <= 0) return;

            const txTime = tx.created_at || '';
            const parts = txTime.split(' ');
            const txDate = parts[0] || '';
            const txTimeHHMM = parts[1] ? parts[1].substring(0, 5) : '';

            let targetIdx = -1;
            if (labels[0] && labels[0].includes(':')) {
                // 分时图：匹配 'HH:MM'
                targetIdx = labels.findIndex(l => l === txTimeHHMM);
                if (targetIdx === -1 && txTimeHHMM) {
                    targetIdx = labels.findIndex(l => l >= txTimeHHMM);
                }
            } else {
                // K线图：匹配 'YYYY-MM-DD'
                targetIdx = labels.findIndex(l => l === txDate);
            }

            if (targetIdx === -1) return;

            const xPos = x.getPixelForValue(targetIdx);
            const yPos = y.getPixelForValue(price);
            if (isNaN(xPos) || isNaN(yPos)) return;
            if (xPos < x.left || xPos > x.right || yPos < y.top || yPos > y.bottom) return;

            // 绘制买卖点指示气泡 (B: 荧光红, S: 荧光绿)
            const badgeRadius = 9;
            const badgeY = isBuy ? Math.min(y.bottom - 12, yPos + 18) : Math.max(y.top + 12, yPos - 18);

            // 连接线
            ctx.beginPath();
            ctx.moveTo(xPos, yPos);
            ctx.lineTo(xPos, isBuy ? badgeY - badgeRadius : badgeY + badgeRadius);
            ctx.strokeStyle = isBuy ? '#eb3323' : '#059669';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // 气泡圆
            ctx.beginPath();
            ctx.arc(xPos, badgeY, badgeRadius, 0, Math.PI * 2);
            ctx.fillStyle = isBuy ? '#eb3323' : '#059669';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // 字母 B / S
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px "JetBrains Mono", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(isBuy ? 'B' : 'S', xPos, badgeY);
        });

        ctx.restore();
    }
};

function updateModalFavButton(symbol) {
    const btn = document.getElementById('ths-modal-fav-btn');
    if (!btn) return;
    const inFav = isInWatchlist(symbol);
    if (inFav) {
        btn.className = 'btn btn-sm btn-warning';
        btn.innerHTML = '<i class="fa-solid fa-star text-amber"></i> <span>已在自选</span>';
    } else {
        btn.className = 'btn btn-sm btn-outline';
        btn.innerHTML = '<i class="fa-regular fa-star"></i> <span>加自选</span>';
    }
}

function toggleWatchlistFromModal() {
    if (!activeThsStock) return;
    toggleWatchlist(activeThsStock.symbol, activeThsStock.name || activeThsStock.symbol, `${activeThsStock.symbol} · 关注自选`);
    updateModalFavButton(activeThsStock.symbol);
}

function prefetchStockDataOnCardRender(stock) {
    if (!stock || !stock.symbol) return;
    const symbol = stock.symbol;
    const prevClose = stock.prev_close || 0;
    
    // 1. 预热分时与日K走势数据
    ['minute', 'daily', 'weekly'].forEach(p => {
        const key = `${symbol}_${p}`;
        if (!thsChartMemoryCache.has(key)) {
            fetch(`/api/stock/chart_data?symbol=${symbol}&period=${p}&prev_close=${prevClose}`)
                .then(r => r.json())
                .then(d => { thsChartMemoryCache.set(key, d); })
                .catch(() => {});
        }
    });

    // 2. 预热个股模拟交易买卖流水
    const txKey = `tx_${symbol}`;
    if (!thsChartMemoryCache.has(txKey)) {
        fetch(`/api/paper/transactions?symbol=${symbol}`)
            .then(r => r.json())
            .then(txs => { thsChartMemoryCache.set(txKey, txs); })
            .catch(() => {});
    }
}

async function openTonghuashunModal(symbol, name, period = 'minute') {
    const cachedStock = window.stockCardCache ? window.stockCardCache.get(symbol) : null;
    activeThsStock = cachedStock ? { ...cachedStock, symbol, name: name || cachedStock.name } : { symbol, name: name || symbol };
    activeThsPeriod = period;

    document.getElementById('ths-m-name').innerText = activeThsStock.name || symbol;
    document.getElementById('ths-m-code').innerText = activeThsStock.symbol;
    document.getElementById('ths-chart-modal').style.display = 'flex';

    // 同步瞬间刷新顶部核心报价与五档盘口（0ms 零延迟）
    if (activeThsStock.latest_price) {
        const isUp = (activeThsStock.change_pct || 0) >= 0;
        const colorClass = isUp ? 'text-red' : 'text-green';
        const sign = isUp ? '+' : '';

        document.getElementById('ths-sub-latest').innerText = `¥${activeThsStock.latest_price}`;
        document.getElementById('ths-sub-latest').className = `val ${colorClass}`;
        document.getElementById('ths-sub-change').innerText = `${sign}${activeThsStock.change_amount || 0}`;
        document.getElementById('ths-sub-change').className = `val ${colorClass}`;
        document.getElementById('ths-sub-pct').innerText = `${sign}${activeThsStock.change_pct || 0}%`;
        document.getElementById('ths-sub-pct').className = `val ${colorClass}`;
        document.getElementById('ths-sub-prev').innerText = `¥${activeThsStock.prev_close || '--'}`;
        document.getElementById('ths-sub-high').innerText = `¥${activeThsStock.high || '--'}`;
        document.getElementById('ths-sub-low').innerText = `¥${activeThsStock.low || '--'}`;
        document.getElementById('ths-divider-price').innerText = `现价: ¥${activeThsStock.latest_price} (${sign}${activeThsStock.change_pct}%)`;

        renderThsOrderBook(activeThsStock.order_book || {}, activeThsStock.prev_close || activeThsStock.latest_price);
        renderThsTicks(activeThsStock.ticks || []);
    }

    updateModalFavButton(symbol);
    updatePeriodTabState(period);
    
    // 如果缺少全量盘口明细，静默并发拉取
    if (!activeThsStock.order_book || !activeThsStock.ticks) {
        fetch(`/api/stock/detail?symbol=${symbol}`)
            .then(r => r.json())
            .then(detail => {
                if (detail && detail.symbol === symbol) {
                    activeThsStock = { ...activeThsStock, ...detail };
                    if (window.stockCardCache) window.stockCardCache.set(symbol, activeThsStock);
                    renderThsOrderBook(activeThsStock.order_book || {}, activeThsStock.prev_close || activeThsStock.latest_price);
                    renderThsTicks(activeThsStock.ticks || []);
                    if (activeThsStock.name) document.getElementById('ths-m-name').innerText = activeThsStock.name;
                }
            })
            .catch(() => {});
    }

    // 异步毫秒级极速渲染走势图
    await loadAndRenderThsChart(symbol, period, false);
    
    // 启动 3 秒无感实时自动轮询看盘
    startThsRealtimePolling();

    // 后台静默预加载其他所有周期 (周K、月K、五日)，实现后续点击 0 延迟秒切
    prefetchStockPeriods(symbol, activeThsStock.prev_close || 0);
}

function prefetchStockPeriods(symbol, prevClose) {
    const periods = ['minute', 'daily', 'weekly', 'monthly', 'fiveday'];
    periods.forEach(p => {
        const key = `${symbol}_${p}`;
        if (!thsChartMemoryCache.has(key)) {
            fetch(`/api/stock/chart_data?symbol=${symbol}&period=${p}&prev_close=${prevClose || 0}`)
                .then(r => r.json())
                .then(d => { thsChartMemoryCache.set(key, d); })
                .catch(() => {});
        }
    });
}

function closeThsChartModal() {
    stopThsRealtimePolling();
    document.getElementById('ths-chart-modal').style.display = 'none';
}

function startThsRealtimePolling() {
    stopThsRealtimePolling();
    thsRealtimePollTimer = setInterval(async () => {
        if (!activeThsStock || document.getElementById('ths-chart-modal').style.display === 'none') {
            stopThsRealtimePolling();
            return;
        }
        if (activeThsPeriod === 'minute') {
            try {
                const symbol = activeThsStock.symbol;
                const prevClose = activeThsStock.prev_close || 0;
                // 添加时间戳 _t 彻底破坏浏览器与代理静态缓存
                const res = await fetch(`/api/stock/chart_data?symbol=${symbol}&period=minute&prev_close=${prevClose}&_t=${Date.now()}`);
                if (res.ok) {
                    const d = await res.json();
                    rawThsChartData = d;

                    // 1. 更新顶部实时行情指示与时间戳
                    const now = new Date();
                    const timeStr = `${now.getFullYear()}/${String(now.getMonth()+1).padStart(2,'0')}/${String(now.getDate()).padStart(2,'0')} ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
                    const timeLabelEl = document.getElementById('ths-sub-time-label');
                    if (timeLabelEl) timeLabelEl.innerText = timeStr;

                    if (d.latest_price !== undefined) {
                        const isUp = (d.change_pct || 0) >= 0;
                        const colorClass = isUp ? 'text-red' : 'text-green';
                        const sign = isUp ? '+' : '';
                        document.getElementById('ths-sub-latest').innerText = `¥${d.latest_price}`;
                        document.getElementById('ths-sub-latest').className = `val ${colorClass}`;
                        document.getElementById('ths-sub-change').innerText = `${sign}${d.change_amount || 0}`;
                        document.getElementById('ths-sub-change').className = `val ${colorClass}`;
                        document.getElementById('ths-sub-pct').innerText = `${sign}${d.change_pct || 0}%`;
                        document.getElementById('ths-sub-pct').className = `val ${colorClass}`;
                        document.getElementById('ths-sub-avg').innerText = `¥${d.avg_price || '--'}`;
                        document.getElementById('ths-m-vol').innerText = `${d.total_volume || '--'}`;
                        document.getElementById('ths-divider-price').innerText = `现价: ¥${d.latest_price} (${sign}${d.change_pct}%)`;
                    }

                    // 2. 平滑刷新 Chart.js 主分时图与成交量图
                    if (thsMainChartInstance && thsMainChartInstance.data && thsMainChartInstance.data.datasets.length >= 2) {
                        thsMainChartInstance.data.datasets[0].data = [...(d.prices || [])];
                        thsMainChartInstance.data.datasets[1].data = [...(d.avg_prices || [])];
                        thsMainChartInstance.update('none');
                    }
                    if (thsVolChartInstance && thsVolChartInstance.data && thsVolChartInstance.data.datasets.length >= 1) {
                        thsVolChartInstance.data.datasets[0].data = [...(d.volumes || [])];
                        thsVolChartInstance.data.datasets[0].backgroundColor = d.vol_colors || '#eb3323';
                        thsVolChartInstance.update('none');
                    }

                    // 3. 实时动态刷新右侧筹码分布与获利盘比例
                    if (d.latest_price !== undefined) {
                        renderMinuteChips(activeThsStock.symbol, d.latest_price);
                    }
                }
            } catch (e) {
                console.error("Realtime polling error", e);
            }
        }
    }, 3000);
}

function stopThsRealtimePolling() {
    if (thsRealtimePollTimer) {
        clearInterval(thsRealtimePollTimer);
        thsRealtimePollTimer = null;
    }
}

function updatePeriodTabState(period) {
    const tabs = ['minute', 'daily', 'weekly', 'monthly', 'fiveday'];
    tabs.forEach(p => {
        const btn = document.getElementById(`ths-tab-${p}`);
        if (btn) {
            if (p === period) btn.classList.add('active');
            else btn.classList.remove('active');
        }
    });

    const isMinute = period === 'minute' || period === 'fiveday';
    document.getElementById('ths-sub-bar-minute').style.display = isMinute ? 'flex' : 'none';
    document.getElementById('ths-sub-bar-kline').style.display = isMinute ? 'none' : 'flex';
    document.getElementById('ths-zoom-controller').style.display = isMinute ? 'none' : 'flex';
    document.getElementById('ths-macd-wrap').style.display = isMinute ? 'none' : 'block';

    // 仅在分时图显示固定时间轴标签与实时看板脉冲标志
    const minuteTimeLabels = document.getElementById('ths-minute-time-labels');
    if (minuteTimeLabels) {
        minuteTimeLabels.style.display = (period === 'minute') ? 'flex' : 'none';
    }
    const liveBadge = document.getElementById('ths-live-badge');
    if (liveBadge) {
        liveBadge.style.display = (period === 'minute') ? 'inline-flex' : 'none';
    }

    const klineLabelMap = { 'daily': '日线', 'weekly': '周线', 'monthly': '月线' };
    if (document.getElementById('ths-kline-type-label')) {
        document.getElementById('ths-kline-type-label').innerText = klineLabelMap[period] || 'K线';
    }
}

function switchThsPeriod(period) {
    if (activeThsPeriod === period) return;
    activeThsPeriod = period;
    updatePeriodTabState(period);
    if (activeThsStock) {
        loadAndRenderThsChart(activeThsStock.symbol, period, false);
    }
}

function toggleChipPanel() {
    const btn = document.getElementById('btn-toggle-chips');
    const isCurrentlyChips = document.getElementById('btn-tab-chips').classList.contains('active');
    if (isCurrentlyChips) {
        switchRightPanel('orderbook');
        btn.classList.remove('active');
    } else {
        switchRightPanel('chips');
        btn.classList.add('active');
    }
}

function switchRightPanel(tab) {
    const btnChips = document.getElementById('btn-tab-chips');
    const btnOb = document.getElementById('btn-tab-orderbook');
    const btnTicks = document.getElementById('btn-tab-ticks');
    const btnTrades = document.getElementById('btn-tab-trades');

    const chipsView = document.getElementById('ths-chips-container');
    const obView = document.getElementById('ths-orderbook-container');
    const ticksView = document.getElementById('ths-ticks-container');
    const tradesView = document.getElementById('ths-trades-container');

    [btnChips, btnOb, btnTicks, btnTrades].filter(Boolean).forEach(b => b.classList.remove('active'));
    if (chipsView) chipsView.style.display = 'none';
    if (obView) obView.style.display = 'none';
    if (ticksView) ticksView.style.display = 'none';
    if (tradesView) tradesView.style.display = 'none';

    if (tab === 'chips') {
        if (btnChips) btnChips.classList.add('active');
        if (chipsView) chipsView.style.display = 'flex';
        const toggleBtn = document.getElementById('btn-toggle-chips');
        if (toggleBtn) toggleBtn.classList.add('active');
        if (rawThsChartData) {
            const currentChips = calculateClientCYQ(rawThsChartData, klineZoomState.endIdx ? klineZoomState.endIdx - 1 : undefined);
            if (currentChips) {
                renderThsChipsChart(currentChips);
            }
        }
    } else if (tab === 'orderbook') {
        if (btnOb) btnOb.classList.add('active');
        if (obView) obView.style.display = 'flex';
        const toggleBtn = document.getElementById('btn-toggle-chips');
        if (toggleBtn) toggleBtn.classList.remove('active');
    } else if (tab === 'ticks') {
        if (btnTicks) btnTicks.classList.add('active');
        if (ticksView) ticksView.style.display = 'block';
        const toggleBtn = document.getElementById('btn-toggle-chips');
        if (toggleBtn) toggleBtn.classList.remove('active');
    } else if (tab === 'trades') {
        if (btnTrades) btnTrades.classList.add('active');
        if (tradesView) tradesView.style.display = 'flex';
        const toggleBtn = document.getElementById('btn-toggle-chips');
        if (toggleBtn) toggleBtn.classList.remove('active');
        renderThsStockTradesDashboard();
    }
}

// --------------------------------------------------------------------------
// 模拟买卖点与交易复盘数据看板渲染
// --------------------------------------------------------------------------
function renderThsStockTradesDashboard() {
    const buyCountEl = document.getElementById('ths-tp-buy-count');
    const sellCountEl = document.getElementById('ths-tp-sell-count');
    const avgCostEl = document.getElementById('ths-tp-avg-cost');
    const realizedPnlEl = document.getElementById('ths-tp-realized-pnl');
    const listContainer = document.getElementById('ths-tp-list-container');

    if (!listContainer) return;
    listContainer.innerHTML = '';

    const txs = activeStockTransactions || [];
    let buyCount = 0, buyShares = 0;
    let sellCount = 0, sellShares = 0;
    let totalRealizedPnl = 0;

    txs.forEach(t => {
        if (t.side === 'BUY') {
            buyCount++;
            buyShares += t.shares;
        } else {
            sellCount++;
            sellShares += t.shares;
            totalRealizedPnl += (t.realized_pnl || 0);
        }
    });

    if (buyCountEl) buyCountEl.innerText = `${buyCount} 次 / ${buyShares.toLocaleString()} 股`;
    if (sellCountEl) sellCountEl.innerText = `${sellCount} 次 / ${sellShares.toLocaleString()} 股`;

    let curAvgCost = 0;
    if (window.PaperTrading && PaperTrading.accountOverview) {
        const pos = (PaperTrading.accountOverview.positions || []).find(p => p.symbol === activeThsStock?.symbol);
        if (pos) curAvgCost = pos.cost_price;
    }
    if (avgCostEl) avgCostEl.innerText = `¥${Number(curAvgCost || 0).toFixed(2)}`;

    if (realizedPnlEl) {
        const sign = totalRealizedPnl >= 0 ? '+' : '';
        const color = totalRealizedPnl >= 0 ? 'text-red' : 'text-green';
        realizedPnlEl.className = `tp-val ${color}`;
        realizedPnlEl.innerText = `${sign}¥${totalRealizedPnl.toFixed(2)}`;
    }

    if (txs.length === 0) {
        listContainer.innerHTML = '<div style="text-align: center; color: var(--text-muted); padding: 25px 10px; font-size: 12px;"><i class="fa-solid fa-receipt" style="font-size: 20px; display: block; margin-bottom: 6px;"></i>该标的暂无买卖交易记录。<br>可点击下方【模拟买入】进行交易建仓。</div>';
        return;
    }

    txs.forEach(t => {
        const isBuy = t.side === 'BUY';
        const badge = isBuy 
            ? '<span style="background: rgba(235,51,35,0.12); color: #eb3323; border: 1px solid rgba(235,51,35,0.3); padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 11px;">B 买入</span>'
            : '<span style="background: rgba(5,150,105,0.12); color: #059669; border: 1px solid rgba(5,150,105,0.3); padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 11px;">S 卖出</span>';

        const pnlStr = (!isBuy && t.realized_pnl !== undefined)
            ? `<span class="${t.realized_pnl >= 0 ? 'text-red' : 'text-green'}" style="font-weight: 700;">${t.realized_pnl >= 0 ? '+' : ''}¥${t.realized_pnl}</span>`
            : '<span style="color: var(--text-muted);">--</span>';

        const row = document.createElement('div');
        row.className = 'ths-tp-row';
        row.innerHTML = `
            <div style="display: flex; align-items: center; gap: 6px;">
                ${badge}
                <span style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: var(--text-muted);">${t.created_at || ''}</span>
            </div>
            <div style="text-align: right; font-family: 'JetBrains Mono', monospace;">
                <strong style="color: var(--text-main);">¥${Number(t.price).toFixed(2)}</strong> × ${t.shares}股
                <div style="font-size: 11px;">盈亏: ${pnlStr}</div>
            </div>
        `;
        listContainer.appendChild(row);
    });
}

// --------------------------------------------------------------------------
// 时间轴平移与缩放控制器 (Zoom & Pan Controller)
// --------------------------------------------------------------------------
function thsZoomIn() {
    if (!rawThsChartData || !rawThsChartData.closes) return;
    const currentLen = klineZoomState.endIdx - klineZoomState.startIdx;
    if (currentLen > 15) {
        const step = Math.max(2, Math.floor(currentLen * 0.2));
        klineZoomState.startIdx = Math.min(klineZoomState.endIdx - 15, klineZoomState.startIdx + step);
        renderThsKlineChart(rawThsChartData, activeThsPeriod);
    }
}

function thsZoomOut() {
    if (!rawThsChartData || !rawThsChartData.closes) return;
    const step = Math.max(3, Math.floor((klineZoomState.endIdx - klineZoomState.startIdx) * 0.25));
    klineZoomState.startIdx = Math.max(0, klineZoomState.startIdx - step);
    renderThsKlineChart(rawThsChartData, activeThsPeriod);
}

function thsPanLeft() {
    if (!rawThsChartData || !rawThsChartData.closes) return;
    const currentLen = klineZoomState.endIdx - klineZoomState.startIdx;
    if (klineZoomState.startIdx > 0) {
        const shift = Math.max(3, Math.floor(currentLen * 0.25));
        const newStart = Math.max(0, klineZoomState.startIdx - shift);
        klineZoomState.endIdx = newStart + currentLen;
        klineZoomState.startIdx = newStart;
        renderThsKlineChart(rawThsChartData, activeThsPeriod);
    }
}

function thsPanRight() {
    if (!rawThsChartData || !rawThsChartData.closes) return;
    const currentLen = klineZoomState.endIdx - klineZoomState.startIdx;
    const maxLen = rawThsChartData.closes.length;
    if (klineZoomState.endIdx < maxLen) {
        const shift = Math.max(3, Math.floor(currentLen * 0.25));
        const newEnd = Math.min(maxLen, klineZoomState.endIdx + shift);
        klineZoomState.startIdx = newEnd - currentLen;
        klineZoomState.endIdx = newEnd;
        renderThsKlineChart(rawThsChartData, activeThsPeriod);
    }
}

function thsZoomReset() {
    if (!rawThsChartData || !rawThsChartData.closes) return;
    const total = rawThsChartData.closes.length;
    klineZoomState.endIdx = total;
    klineZoomState.startIdx = Math.max(0, total - 45);
    renderThsKlineChart(rawThsChartData, activeThsPeriod);
}

// --------------------------------------------------------------------------
// 数据加载与图表编排 (支持毫秒级内存缓存与极速并行渲染)
// --------------------------------------------------------------------------
async function loadAndRenderThsChart(symbol, period) {
    try {
        let stock = activeThsStock || {};

        // 1. 高速并行数据获取 (走势数据 + 模拟交易成交流水并发请求)
        const cacheKey = `${symbol}_${period}`;
        const txKey = `tx_${symbol}`;

        let chartPromise;
        if (thsChartMemoryCache.has(cacheKey)) {
            chartPromise = Promise.resolve(thsChartMemoryCache.get(cacheKey));
        } else {
            chartPromise = fetch(`/api/stock/chart_data?symbol=${symbol}&period=${period}&prev_close=${stock.prev_close || 0}`)
                .then(r => r.json())
                .then(d => {
                    thsChartMemoryCache.set(cacheKey, d);
                    return d;
                });
        }

        let txPromise;
        if (thsChartMemoryCache.has(txKey)) {
            txPromise = Promise.resolve(thsChartMemoryCache.get(txKey));
        } else {
            txPromise = fetch(`/api/paper/transactions?symbol=${symbol}`)
                .then(r => r.json())
                .then(txs => {
                    thsChartMemoryCache.set(txKey, txs);
                    return txs;
                })
                .catch(() => []);
        }

        const [chartData, transactions] = await Promise.all([chartPromise, txPromise]);
        rawThsChartData = chartData;
        activeStockTransactions = Array.isArray(transactions) ? transactions : [];

        // 2. 更新买卖点复盘徽章
        const btnTrades = document.getElementById('btn-tab-trades');
        if (btnTrades) {
            btnTrades.innerHTML = `🎯 买卖点复盘 (${activeStockTransactions.length})`;
        }
        if (btnTrades && btnTrades.classList.contains('active')) {
            renderThsStockTradesDashboard();
        }

        // 3. 极速渲染走势图
        if (period === 'minute') {
            const legendEl = document.querySelector('.ths-scale-legend-top');
            if (legendEl) legendEl.style.display = 'none';
            document.getElementById('ths-vol-title').innerText = "分时量 ▾";
            document.getElementById('ths-sub-avg').innerText = `¥${chartData.avg_price || stock.latest_price || '--'}`;
            document.getElementById('ths-m-vol').innerText = `${chartData.total_volume || stock.volume || '--'}`;
            document.getElementById('ths-m-to').innerText = `${stock.turnover_rate || '--'}`;
            renderThsMinuteChart(chartData);
        } else if (period === 'fiveday') {
            const legendEl = document.querySelector('.ths-scale-legend-top');
            if (legendEl) legendEl.style.display = 'none';
            document.getElementById('ths-vol-title').innerText = "五日分时量 ▾";
            document.getElementById('ths-sub-avg').innerText = `¥${chartData.avg_prices ? chartData.avg_prices.slice(-1)[0] : stock.latest_price || '--'}`;
            renderThsMinuteChart(chartData);
        } else {
            const legendEl = document.querySelector('.ths-scale-legend-top');
            if (legendEl) legendEl.style.display = 'flex';
            const total = (chartData.closes || []).length;
            klineZoomState.totalBars = total;
            klineZoomState.endIdx = total;
            klineZoomState.startIdx = Math.max(0, total - 45);

            renderThsKlineChart(chartData, period);
        }

    } catch (e) {
        console.error("Load THS chart error", e);
    }
}

function renderThsMinuteChart(data) {
    const ctxMain = document.getElementById('thsCanvasMain');
    const ctxVol = document.getElementById('thsCanvasVolume');
    if (!ctxMain || !ctxVol) return;

    if (thsMainChartInstance) {
        thsMainChartInstance.destroy();
        thsMainChartInstance = null;
    }
    if (thsVolChartInstance) {
        thsVolChartInstance.destroy();
        thsVolChartInstance = null;
    }
    if (thsMacdChartInstance) {
        thsMacdChartInstance.destroy();
        thsMacdChartInstance = null;
    }

    const isDark = document.body.classList.contains('dark-theme');
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.04)';
    const tickColor = isDark ? '#94a3b8' : '#64748b';
    const priceColor = isDark ? '#38bdf8' : '#1f2937';

    const prevClose = Number(data.prev_close) || 10.0;
    const rawPrices = data.prices || [];
    const rawAvg = data.avg_prices || [];
    const prices = rawPrices.map(v => (v === null || v === undefined || v === '') ? null : Number(v));
    const avgPrices = rawAvg.map(v => (v === null || v === undefined || v === '') ? null : Number(v));

    // 1. 计算合适的对称缩放步长 (对标专业金融标准图例)
    const validPrices = prices.filter(p => p !== null && !isNaN(p) && p > 0);
    const maxP = validPrices.length ? Math.max(...validPrices) : prevClose;
    const minP = validPrices.length ? Math.min(...validPrices) : prevClose;
    const rawDevPct = Math.max(
        Math.abs(maxP - prevClose) / prevClose,
        Math.abs(prevClose - minP) / prevClose,
        0.012
    ) * 100;

    const targetSteps = (rawDevPct > 5.0) ? 2 : 4;
    const rawStep = (rawDevPct * 1.05) / targetSteps;
    const neatSteps = [0.15, 0.2, 0.25, 0.35, 0.5, 0.6, 0.75, 0.9, 1.0, 1.25, 1.5, 1.85, 2.0, 2.25, 2.5, 2.77, 3.0, 3.5, 4.0, 5.0, 5.54, 7.5, 10.0];
    const stepPct = neatSteps.find(s => s >= rawStep) || (Math.ceil(rawStep * 10) / 10);
    const totalMaxPct = stepPct * targetSteps;

    const highScale = prevClose * (1 + totalMaxPct / 100);
    const lowScale = prevClose * (1 - totalMaxPct / 100);

    // 2. 构建上方 + 零轴 + 下方 等距水平刻度点
    const levels = [];
    for (let i = targetSteps; i >= -targetSteps; i--) {
        const pct = i * stepPct;
        const p = prevClose * (1 + pct / 100);
        levels.push({ step: i, pct: pct, price: p });
    }

    // 分时多档对称等距坐标轴与零轴基准线插件
    const minuteMultiLevelPlugin = {
        id: 'minuteMultiLevelScale',
        afterDraw(chart) {
            const { ctx, scales: { x, y } } = chart;
            if (!y || !x) return;

            const redColor = '#eb3323';
            const greenColor = '#059669';
            const grayColor = isDark ? '#94a3b8' : '#64748b';

            ctx.save();
            ctx.font = '10px monospace';

            levels.forEach(lvl => {
                const yPos = y.getPixelForValue(lvl.price);
                if (isNaN(yPos)) return;

                // 绘制水平虚线网格
                ctx.setLineDash(lvl.step === 0 ? [5, 4] : [2, 3]);
                ctx.strokeStyle = lvl.step === 0 
                    ? (isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(0, 0, 0, 0.25)')
                    : (isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)');
                ctx.lineWidth = lvl.step === 0 ? 1.1 : 0.8;
                ctx.beginPath();
                ctx.moveTo(x.left, yPos);
                ctx.lineTo(x.right, yPos);
                ctx.stroke();

                // 绘制左侧价格与右侧涨跌幅文本
                let textColor = grayColor;
                if (lvl.step > 0) textColor = redColor;
                else if (lvl.step < 0) textColor = greenColor;

                ctx.fillStyle = textColor;
                ctx.textAlign = 'left';
                const yTextOffset = (lvl.step === targetSteps) ? 10 : ((lvl.step === -targetSteps) ? -3 : 3);
                ctx.fillText(lvl.price.toFixed(2), x.left + 3, yPos + yTextOffset);

                ctx.textAlign = 'right';
                const sign = lvl.step > 0 ? '+' : '';
                ctx.fillText(`${sign}${lvl.pct.toFixed(2)}%`, x.right - 3, yPos + yTextOffset);
            });

            // 若为单日分时图，绘制中午 11:30/13:00 垂直分割虚线及 09:30 / 11:30 / 15:00 底部时间刻度
            if (data.period === 'minute') {
                const midX = x.getPixelForValue(120) || (x.left + (x.right - x.left) * 0.5);
                ctx.setLineDash([3, 3]);
                ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.10)';
                ctx.beginPath();
                ctx.moveTo(midX, y.top);
                ctx.lineTo(midX, y.bottom);
                ctx.stroke();

                // 底部固定时间刻度标签
                ctx.fillStyle = grayColor;
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'left';
                ctx.fillText('09:30', x.left + 2, y.bottom + 14);

                ctx.textAlign = 'center';
                ctx.fillText('11:30', midX, y.bottom + 14);

                ctx.textAlign = 'right';
                ctx.fillText('15:00', x.right - 2, y.bottom + 14);
            }

            // 若为五日图，绘制 5 个交易日之间的垂直分割虚线及底部日期标签
            if (data.period === 'fiveday' && data.dates && data.dates.length >= 2) {
                const numDays = data.dates.length;
                const daySlotWidth = (x.right - x.left) / numDays;
                ctx.setLineDash([3, 3]);
                ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.10)';
                ctx.fillStyle = grayColor;
                ctx.textAlign = 'center';
                ctx.font = '10px sans-serif';

                for (let d = 0; d < numDays; d++) {
                    // 绘制日期文字
                    const textX = x.left + (d + 0.5) * daySlotWidth;
                    ctx.fillText(data.dates[d], textX, y.bottom + 14);

                    // 绘制日期间分隔线
                    if (d > 0) {
                        const xLine = x.left + d * daySlotWidth;
                        ctx.beginPath();
                        ctx.moveTo(xLine, y.top);
                        ctx.lineTo(xLine, y.bottom);
                        ctx.stroke();
                    }
                }
            }

            ctx.restore();
        }
    };

    // 分时价格曲线 (雪球蓝/深色) + 均价线 (琥珀黄)
    thsMainChartInstance = new Chart(ctxMain, {
        type: 'line',
        data: {
            labels: data.times || [],
            datasets: [
                {
                    label: '分时价格',
                    data: prices,
                    borderColor: priceColor,
                    backgroundColor: isDark ? 'rgba(56, 189, 248, 0.05)' : 'rgba(0, 136, 255, 0.04)',
                    fill: false,
                    borderWidth: 1.4,
                    pointRadius: 0,
                    tension: 0.05,
                    spanGaps: false // 关键：未来未发生分钟及跨天不连线
                },
                {
                    label: '均价线',
                    data: avgPrices,
                    borderColor: '#f59e0b',
                    borderWidth: 1.1,
                    pointRadius: 0,
                    tension: 0.1,
                    fill: false,
                    spanGaps: false
                }
            ]
        },
        plugins: [minuteMultiLevelPlugin, thsTradePointsPlugin],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            animations: false,
            interaction: { mode: 'index', intersect: false, axis: 'x' },
            onHover: (e, elements) => {
                if (elements && elements.length > 0) {
                    updateMinuteHoverStats(data, elements[0].index);
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => items[0] ? `时间: ${items[0].label}` : '',
                        label: function(ctx) {
                            if (ctx.raw === null || isNaN(ctx.raw)) return '';
                            const p = Number(ctx.raw);
                            const changePct = (((p - prevClose) / prevClose) * 100).toFixed(2);
                            const sign = changePct >= 0 ? '+' : '';
                            return `${ctx.dataset.label}: ¥${p.toFixed(2)} (${sign}${changePct}%)`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    ticks: { display: false },
                    grid: { display: false }
                },
                y: {
                    min: lowScale,
                    max: highScale,
                    ticks: { display: false },
                    grid: { display: false }
                }
            }
        }
    });

    // 分时量副图垂直分割线插件
    const volDividerPlugin = {
        id: 'volDividerPlugin',
        afterDraw(chart) {
            const { ctx, scales: { x, y } } = chart;
            if (!x || !y) return;
            ctx.save();
            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.10)';
            if (data.period === 'minute') {
                const midX = x.getPixelForValue(120) || (x.left + (x.right - x.left) * 0.5);
                ctx.beginPath();
                ctx.moveTo(midX, y.top);
                ctx.lineTo(midX, y.bottom);
                ctx.stroke();
            } else if (data.period === 'fiveday' && data.dates && data.dates.length >= 2) {
                const numDays = data.dates.length;
                const daySlotWidth = (x.right - x.left) / numDays;
                for (let d = 1; d < numDays; d++) {
                    const xLine = x.left + d * daySlotWidth;
                    ctx.beginPath();
                    ctx.moveTo(xLine, y.top);
                    ctx.lineTo(xLine, y.bottom);
                    ctx.stroke();
                }
            }
            ctx.restore();
        }
    };

    // 分时量柱状图 (支持无碰撞全视口悬停触发，无论鼠标是否直接在柱条上)
    thsVolChartInstance = new Chart(ctxVol, {
        type: 'bar',
        data: {
            labels: data.times || [],
            datasets: [{
                label: '分时量',
                data: data.volumes || [],
                backgroundColor: data.vol_colors || '#eb3323',
                borderWidth: 0,
                barPercentage: 1.0,
                categoryPercentage: 1.0
            }]
        },
        plugins: [volDividerPlugin],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            animations: false,
            interaction: { mode: 'index', intersect: false, axis: 'x' },
            onHover: (e, elements) => {
                if (elements && elements.length > 0) {
                    updateMinuteHoverStats(data, elements[0].index);
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => items[0] ? `时间: ${items[0].label}` : '',
                        label: function(ctx) {
                            const idx = ctx.dataIndex;
                            const v = ctx.raw !== null ? ctx.raw : 0;
                            const p = (data.prices && data.prices[idx] !== null) ? `¥${data.prices[idx]}` : '--';
                            const avgP = (data.avg_prices && data.avg_prices[idx] !== null) ? `¥${data.avg_prices[idx]}` : '--';
                            return [
                                `分时成交量: ${v} 手`,
                                `现价: ${p}`,
                                `均价: ${avgP}`
                            ];
                        }
                    }
                }
            },
            scales: {
                x: { display: false },
                y: {
                    ticks: { color: tickColor, font: { size: 9 }, maxTicksLimit: 3 },
                    grid: { color: gridColor }
                }
            }
        }
    });

    // 3. 同步极速渲染右侧筹码分布图 (基于 120 交易日真实持仓衰减模型与实时分时最新价)
    renderMinuteChips(activeThsStock ? activeThsStock.symbol : '', data.latest_price || data.prev_close);
}

function updateMinuteHoverStats(data, idx) {
    if (!data || idx < 0 || idx >= (data.times || []).length) return;
    const t = data.times[idx];
    const p = data.prices ? data.prices[idx] : null;
    const ap = data.avg_prices ? data.avg_prices[idx] : null;
    const v = data.volumes ? data.volumes[idx] : null;
    const prevClose = data.prev_close || 10.0;

    if (v !== null && v !== undefined) {
        const volEl = document.getElementById('ths-m-vol');
        if (volEl) volEl.innerText = `${v}手`;
    }
    if (ap !== null && ap !== undefined) {
        const avgEl = document.getElementById('ths-sub-avg');
        if (avgEl) avgEl.innerText = `¥${ap}`;
    }
    if (p !== null && p !== undefined && p > 0) {
        const chg = p - prevClose;
        const pct = (chg / prevClose) * 100;
        const isUp = chg >= 0;
        const colorClass = isUp ? 'text-red' : 'text-green';
        const sign = isUp ? '+' : '';

        const latestEl = document.getElementById('ths-sub-latest');
        if (latestEl) {
            latestEl.innerText = `¥${p}`;
            latestEl.className = `val ${colorClass}`;
        }
        const chgEl = document.getElementById('ths-sub-change');
        if (chgEl) {
            chgEl.innerText = `${sign}${chg.toFixed(2)}`;
            chgEl.className = `val ${colorClass}`;
        }
        const pctEl = document.getElementById('ths-sub-pct');
        if (pctEl) {
            pctEl.innerText = `${sign}${pct.toFixed(2)}%`;
            pctEl.className = `val ${colorClass}`;
        }
        const timeLabel = document.getElementById('ths-sub-time-label');
        if (timeLabel && t) {
            timeLabel.innerText = `${t} 盘中分时`;
        }
    }
}

async function renderMinuteChips(symbol, latestPrice) {
    if (!symbol) return;
    const dailyKey = `${symbol}_daily`;
    let dailyData = thsChartMemoryCache.get(dailyKey);

    if (!dailyData) {
        try {
            const res = await fetch(`/api/stock/chart_data?symbol=${symbol}&period=daily`);
            if (res.ok) {
                dailyData = await res.json();
                thsChartMemoryCache.set(dailyKey, dailyData);
            }
        } catch (e) {}
    }

    if (dailyData && dailyData.closes && dailyData.closes.length > 0) {
        // 如果有最新分时实时价格，将收盘价动态对齐以实现筹码峰获利盘实时计算
        const currentData = { ...dailyData };
        if (latestPrice && latestPrice > 0) {
            const closesCopy = [...dailyData.closes];
            closesCopy[closesCopy.length - 1] = Number(latestPrice);
            currentData.closes = closesCopy;
        }
        const chips = calculateClientCYQ(currentData, currentData.closes.length - 1);
        if (chips) {
            renderThsChipsChart(chips, '最新筹码');
        }
    }
}

function renderThsKlineChart(data, period) {
    const ctxMain = document.getElementById('thsCanvasMain');
    const ctxVol = document.getElementById('thsCanvasVolume');
    const ctxMacd = document.getElementById('thsCanvasMACD');
    if (!ctxMain || !ctxVol) return;

    if (thsMainChartInstance) thsMainChartInstance.destroy();
    if (thsVolChartInstance) thsVolChartInstance.destroy();
    if (thsMacdChartInstance) thsMacdChartInstance.destroy();

    const isDark = document.body.classList.contains('dark-theme');
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';
    const tickColor = isDark ? '#94a3b8' : '#64748b';

    const start = klineZoomState.startIdx;
    const end = klineZoomState.endIdx;

    const dates = (data.dates || []).slice(start, end);
    const closes = (data.closes || []).slice(start, end);
    const opens = (data.opens || []).slice(start, end);
    const highs = (data.highs || []).slice(start, end);
    const lows = (data.lows || []).slice(start, end);
    const volumes = (data.volumes || []).slice(start, end);
    const volColors = (data.vol_colors || []).slice(start, end);

    const ma5 = (data.ma5 || []).slice(start, end);
    const ma10 = (data.ma10 || []).slice(start, end);
    const ma20 = (data.ma20 || []).slice(start, end);
    const ma30 = (data.ma30 || []).slice(start, end);
    const ma60 = (data.ma60 || []).slice(start, end);
    const volMa5 = (data.vol_ma5 || []).slice(start, end);
    const volMa10 = (data.vol_ma10 || []).slice(start, end);

    // 更新指标栏数值
    if (ma5.length > 0) document.getElementById('ths-ma5-val').innerText = ma5.slice(-1)[0];
    if (ma10.length > 0) document.getElementById('ths-ma10-val').innerText = ma10.slice(-1)[0];
    if (ma20.length > 0) document.getElementById('ths-ma20-val').innerText = ma20.slice(-1)[0];
    if (ma30.length > 0) document.getElementById('ths-ma30-val').innerText = ma30.slice(-1)[0];
    if (ma60.length > 0 && document.getElementById('ths-ma60-val')) document.getElementById('ths-ma60-val').innerText = ma60.slice(-1)[0];

    const maxP = Math.max(...highs, ...closes);
    const minP = Math.min(...lows, ...closes);
    const padding = (maxP - minP) * 0.05 || 0.5;
    const yMin = Math.max(0, minP - padding);
    const yMax = maxP + padding;

    document.getElementById('ths-scale-high').innerText = `最高: ¥${maxP}`;
    document.getElementById('ths-scale-mid').innerText = `现价: ¥${closes.slice(-1)[0]}`;
    document.getElementById('ths-scale-low').innerText = `最低: ¥${minP}`;

    // 中国 A 股标准蜡烛图 (空心红阳线 + 实心绿阴线 + 极值标注) 插件
    const chineseCandlestickPlugin = {
        id: 'chineseCandlestick',
        beforeDatasetsDraw(chart) {
            const { ctx, scales: { x, y } } = chart;
            const meta = chart.getDatasetMeta(0);
            if (!meta || !meta.data || meta.data.length === 0) return;

            let highestVal = -Infinity, highestIdx = -1;
            let lowestVal = Infinity, lowestIdx = -1;

            const hollowBg = isDark ? '#0a101d' : '#ffffff';
            const redColor = '#eb3323';
            const greenColor = '#059669';
            const numBars = meta.data.length;
            const barWidth = Math.max(3, Math.min(18, (x.width / numBars) * 0.72));

            // 绘制每一根 K 线
            for (let i = 0; i < numBars; i++) {
                const el = meta.data[i];
                if (!el) continue;
                const xPos = el.x;
                const o = opens[i];
                const c = closes[i];
                const h = highs[i];
                const l = lows[i];

                if (h > highestVal) { highestVal = h; highestIdx = i; }
                if (l < lowestVal) { lowestVal = l; lowestIdx = i; }

                const yOpen = y.getPixelForValue(o);
                const yClose = y.getPixelForValue(c);
                const yHigh = y.getPixelForValue(h);
                const yLow = y.getPixelForValue(l);

                const isUp = c >= o;

                ctx.save();
                if (isUp) {
                    // 阳线: 红线上/下影线 + 空心红框
                    ctx.strokeStyle = redColor;
                    ctx.fillStyle = hollowBg;
                    ctx.lineWidth = 1.2;

                    // 上下影线
                    ctx.beginPath();
                    ctx.moveTo(xPos, yHigh);
                    ctx.lineTo(xPos, yLow);
                    ctx.stroke();

                    // 空心框
                    const topY = Math.min(yOpen, yClose);
                    const boxHeight = Math.max(2, Math.abs(yClose - yOpen));
                    ctx.fillRect(xPos - barWidth / 2, topY, barWidth, boxHeight);
                    ctx.strokeRect(xPos - barWidth / 2, topY, barWidth, boxHeight);
                } else {
                    // 阴线: 绿线上/下影线 + 实心绿块
                    ctx.strokeStyle = greenColor;
                    ctx.fillStyle = greenColor;
                    ctx.lineWidth = 1.2;

                    // 上下影线
                    ctx.beginPath();
                    ctx.moveTo(xPos, yHigh);
                    ctx.lineTo(xPos, yLow);
                    ctx.stroke();

                    // 实心块
                    const topY = Math.min(yOpen, yClose);
                    const boxHeight = Math.max(2, Math.abs(yClose - yOpen));
                    ctx.fillRect(xPos - barWidth / 2, topY, barWidth, boxHeight);
                }
                ctx.restore();
            }

            // 绘制最高价标注 (例如 13803.48 ──┐)
            if (highestIdx >= 0 && meta.data[highestIdx]) {
                const hX = meta.data[highestIdx].x;
                const hY = y.getPixelForValue(highestVal);
                ctx.save();
                ctx.fillStyle = isDark ? '#f8fafc' : '#1f2937';
                ctx.font = 'bold 10px monospace';
                const isRightHalf = hX > x.left + x.width / 2;
                ctx.textAlign = isRightHalf ? 'right' : 'left';
                const label = isRightHalf ? `${highestVal.toFixed(2)} ──┐` : `┌── ${highestVal.toFixed(2)}`;
                ctx.fillText(label, hX, Math.max(y.top + 12, hY - 3));
                ctx.restore();
            }

            // 绘制最低价标注 (例如 └── 13705.25)
            if (lowestIdx >= 0 && meta.data[lowestIdx]) {
                const lX = meta.data[lowestIdx].x;
                const lY = y.getPixelForValue(lowestVal);
                ctx.save();
                ctx.fillStyle = isDark ? '#f8fafc' : '#1f2937';
                ctx.font = 'bold 10px monospace';
                const isRightHalf = lX > x.left + x.width / 2;
                ctx.textAlign = isRightHalf ? 'right' : 'left';
                const label = isRightHalf ? `${lowestVal.toFixed(2)} ──┘` : `└── ${lowestVal.toFixed(2)}`;
                ctx.fillText(label, lX, Math.min(y.bottom - 4, lY + 12));
                ctx.restore();
            }
        }
    };

    // 1. K 线主图（蜡烛柱 + MA5/10/20/30/60 均线折线）
    const mainDatasets = [
        {
            label: '收盘价',
            data: closes,
            borderColor: 'transparent',
            pointRadius: 0,
            showLine: false
        },
        { label: 'MA5', data: ma5, borderColor: '#f97316', borderWidth: 1.3, pointRadius: 0, tension: 0.1 },
        { label: 'MA10', data: ma10, borderColor: '#2563eb', borderWidth: 1.3, pointRadius: 0, tension: 0.1 },
        { label: 'MA20', data: ma20, borderColor: '#d946ef', borderWidth: 1.3, pointRadius: 0, tension: 0.1 },
        { label: 'MA30', data: ma30, borderColor: '#dc2626', borderWidth: 1.3, pointRadius: 0, tension: 0.1 }
    ];

    if (ma60.length > 0) {
        mainDatasets.push({ label: 'MA60', data: ma60, borderColor: '#059669', borderWidth: 1.3, pointRadius: 0, tension: 0.1 });
    }

    thsMainChartInstance = new Chart(ctxMain, {
        type: 'line',
        data: { labels: dates, datasets: mainDatasets },
        plugins: [chineseCandlestickPlugin, thsTradePointsPlugin],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            animations: false,
            interaction: { mode: 'index', intersect: false, axis: 'x' },
            onHover: (e, elements) => {
                if (elements && elements.length > 0) {
                    updateKlineTopSubBar(data, start + elements[0].index);
                }
            },
            onClick: (e, elements, chart) => {
                const { scales: { x } } = chart;
                if (!x) return;
                const pos = Chart.helpers.getRelativePosition(e, chart);
                const dataX = x.getValueForPixel(pos.x);
                const localIdx = Math.round(dataX);
                if (localIdx >= 0 && localIdx < dates.length) {
                    const globalIdx = start + localIdx;
                    updateKlineTopSubBar(data, globalIdx);
                    const dynChips = calculateClientCYQ(data, globalIdx, minP, maxP);
                    if (dynChips) {
                        renderThsChipsChart(dynChips, data.dates[globalIdx]);
                    }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => `日期: ${items[0].label}`,
                        label: function(ctx) {
                            if (ctx.datasetIndex === 0) {
                                const idx = ctx.dataIndex;
                                return `开: ¥${opens[idx]}  收: ¥${closes[idx]}  高: ¥${highs[idx]}  低: ¥${lows[idx]}`;
                            }
                            return `${ctx.dataset.label}: ¥${ctx.raw}`;
                        }
                    }
                }
            },
            scales: {
                x: { ticks: { color: tickColor, font: { size: 10 }, maxTicksLimit: 6 }, grid: { color: gridColor } },
                y: {
                    min: yMin,
                    max: yMax,
                    ticks: { color: tickColor, font: { size: 10 } },
                    grid: { color: gridColor }
                }
            }
        }
    });

    // 2. 成交量副图 (Volume + M5/M10, 支持任意位置悬停触发)
    const volDatasets = [
        {
            type: 'bar',
            label: '成交量',
            data: volumes,
            backgroundColor: volColors,
            borderWidth: 0,
            barPercentage: 0.8
        },
        {
            type: 'line',
            label: 'M5',
            data: volMa5,
            borderColor: '#f97316',
            borderWidth: 1.0,
            pointRadius: 0
        },
        {
            type: 'line',
            label: 'M10',
            data: volMa10,
            borderColor: '#2563eb',
            borderWidth: 1.0,
            pointRadius: 0
        }
    ];

    thsVolChartInstance = new Chart(ctxVol, {
        data: { labels: dates, datasets: volDatasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            animations: false,
            interaction: { mode: 'index', intersect: false, axis: 'x' },
            onHover: (e, elements) => {
                if (elements && elements.length > 0) {
                    updateKlineTopSubBar(data, start + elements[0].index);
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => `日期: ${items[0].label}`,
                        label: function(ctx) {
                            if (ctx.datasetIndex === 0) {
                                return `成交量: ${ctx.raw} 手`;
                            }
                            return `${ctx.dataset.label}: ${ctx.raw}万`;
                        }
                    }
                }
            },
            scales: {
                x: { display: false },
                y: { ticks: { color: tickColor, font: { size: 9 }, maxTicksLimit: 3 }, grid: { color: gridColor } }
            }
        }
    });

    // 3. MACD 指标副图
    if (ctxMacd && data.macd) {
        const diff = (data.macd.diff || []).slice(start, end);
        const dea = (data.macd.dea || []).slice(start, end);
        const macdHist = (data.macd.macd || []).slice(start, end);
        const histColors = macdHist.map(v => v >= 0 ? '#eb3323' : '#059669');

        if (diff.length > 0) document.getElementById('ths-diff-val').innerText = (diff.slice(-1)[0] >= 0 ? '+' : '') + diff.slice(-1)[0];
        if (dea.length > 0) document.getElementById('ths-dea-val').innerText = (dea.slice(-1)[0] >= 0 ? '+' : '') + dea.slice(-1)[0];
        if (macdHist.length > 0) document.getElementById('ths-macd-val').innerText = (macdHist.slice(-1)[0] >= 0 ? '+' : '') + macdHist.slice(-1)[0];

        thsMacdChartInstance = new Chart(ctxMacd, {
            data: {
                labels: dates,
                datasets: [
                    {
                        type: 'bar',
                        label: 'MACD',
                        data: macdHist,
                        backgroundColor: histColors,
                        borderWidth: 0,
                        barPercentage: 0.6
                    },
                    {
                        type: 'line',
                        label: 'DIFF',
                        data: diff,
                        borderColor: isDark ? '#f8fafc' : '#1f2937',
                        borderWidth: 1.0,
                        pointRadius: 0
                    },
                    {
                        type: 'line',
                        label: 'DEA',
                        data: dea,
                        borderColor: '#f97316',
                        borderWidth: 1.0,
                        pointRadius: 0
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                animations: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { display: false },
                    y: { ticks: { color: tickColor, font: { size: 9 }, maxTicksLimit: 3 }, grid: { color: gridColor } }
                }
            }
        });
    }

    // 4. 同步更新右侧筹码分布图 (基于 120 交易日真实有效持仓全价格区间)
    const klineChips = calculateClientCYQ(data, end - 1);
    if (klineChips) {
        renderThsChipsChart(klineChips, dates[dates.length - 1]);
    }

    // 绑定鼠标滚轮缩放与左右拖拽平移监听器
    attachChartInteractiveListeners();
}

// 更新 K 线顶部指示栏数值
function updateKlineTopSubBar(data, globalIdx) {
    if (!data || globalIdx < 0 || globalIdx >= (data.closes || []).length) return;
    if (data.ma5 && data.ma5[globalIdx] !== undefined) document.getElementById('ths-ma5-val').innerText = data.ma5[globalIdx];
    if (data.ma10 && data.ma10[globalIdx] !== undefined) document.getElementById('ths-ma10-val').innerText = data.ma10[globalIdx];
    if (data.ma20 && data.ma20[globalIdx] !== undefined) document.getElementById('ths-ma20-val').innerText = data.ma20[globalIdx];
    if (data.ma30 && data.ma30[globalIdx] !== undefined) document.getElementById('ths-ma30-val').innerText = data.ma30[globalIdx];
    if (data.ma60 && data.ma60[globalIdx] !== undefined && document.getElementById('ths-ma60-val')) document.getElementById('ths-ma60-val').innerText = data.ma60[globalIdx];
}

// --------------------------------------------------------------------------
// 动态 CYQ 筹码分布算法 (精细至 0.01 元微区间)
// --------------------------------------------------------------------------
function calculateClientCYQ(data, endIdx, boundMin, boundMax) {
    if (!data || !data.closes || data.closes.length === 0) return data ? data.chips : null;
    
    const cutIdx = Math.min(data.closes.length - 1, Math.max(0, endIdx !== undefined ? endIdx : data.closes.length - 1));
    const highs = data.highs ? data.highs.slice(0, cutIdx + 1) : data.closes.slice(0, cutIdx + 1);
    const lows = data.lows ? data.lows.slice(0, cutIdx + 1) : data.closes.slice(0, cutIdx + 1);
    const closes = data.closes.slice(0, cutIdx + 1);
    const volumes = data.volumes ? data.volumes.slice(0, cutIdx + 1) : new Array(closes.length).fill(10000);
    const selectedPrice = closes[closes.length - 1];

    const minP = boundMin !== undefined ? boundMin : Math.min(...lows);
    const maxP = boundMax !== undefined ? boundMax : Math.max(...highs);
    if (maxP <= minP) return data.chips || null;

    const numBins = Math.min(240, Math.max(120, Math.round((maxP - minP) / 0.01)));
    const actualBinSize = (maxP - minP) / numBins;

    const priceLevels = [];
    for (let i = 0; i < numBins; i++) {
        priceLevels.push(Number((minP + i * actualBinSize).toFixed(2)));
    }

    const chips = new Array(numBins).fill(0);
    const avgVol = volumes.reduce((a, b) => a + (b || 0), 0) / Math.max(1, volumes.length);

    for (let i = 0; i < closes.length; i++) {
        const h = highs[i] || closes[i];
        const l = lows[i] || closes[i];
        const c = closes[i];
        const v = volumes[i] || 10000;

        // 动态换手衰减因子 (基于成交量相对均量的比值，平滑在 0.01 ~ 0.15 之间)
        const turnoverFactor = Math.min(0.15, Math.max(0.01, (v / Math.max(1, avgVol)) * 0.035));
        const retention = 1.0 - turnoverFactor;

        for (let b = 0; b < numBins; b++) chips[b] *= retention;

        // 三角概率密度分布，峰值位于典型价 (High + Low + 2*Close) / 4
        const centerP = (h + l + 2.0 * c) / 4.0;
        const startBin = Math.max(0, Math.min(numBins - 1, Math.floor((l - minP) / actualBinSize)));
        const endBin = Math.max(0, Math.min(numBins - 1, Math.floor((h - minP) / actualBinSize)));
        const span = Math.max(0.01, h - l);

        let totalW = 0.0;
        const binWeights = [];
        for (let b = startBin; b <= endBin; b++) {
            const p = priceLevels[b];
            const dist = Math.abs(p - centerP);
            const w = Math.max(0.05, 1.0 - dist / span);
            binWeights.push({ b, w });
            totalW += w;
        }

        if (totalW > 0) {
            for (let k = 0; k < binWeights.length; k++) {
                chips[binWeights[k].b] += (binWeights[k].w / totalW) * turnoverFactor;
            }
        }
    }

    const totalChips = chips.reduce((a, b) => a + b, 0) || 1.0;
    let profitChips = 0;
    let costSum = 0;
    const cdf = [];
    let cum = 0;

    for (let b = 0; b < numBins; b++) {
        const p = priceLevels[b];
        const w = chips[b];
        if (p <= selectedPrice) profitChips += w;
        costSum += p * w;
        cum += w;
        cdf.push(cum / totalChips);
    }

    const profitRatio = Number(((profitChips / totalChips) * 100).toFixed(2));
    const avgCost = Number((costSum / totalChips).toFixed(2));

    const getPriceAtQuantile = (q) => {
        for (let i = 0; i < cdf.length; i++) {
            if (cdf[i] >= q) return priceLevels[i];
        }
        return priceLevels[priceLevels.length - 1];
    };

    const p5 = getPriceAtQuantile(0.05);
    const p95 = getPriceAtQuantile(0.95);
    const p15 = getPriceAtQuantile(0.15);
    const p85 = getPriceAtQuantile(0.85);

    const conc90 = (p95 + p5) > 0 ? Number((((p95 - p5) / (p95 + p5)) * 100).toFixed(2)) : 0;
    const conc70 = (p85 + p15) > 0 ? Number((((p85 - p15) / (p85 + p15)) * 100).toFixed(2)) : 0;

    const maxChip = Math.max(...chips) || 1.0;
    const chipBars = [];
    for (let b = numBins - 1; b >= 0; b--) {
        const p = priceLevels[b];
        chipBars.push({
            price: p,
            chips: Number(chips[b].toFixed(4)),
            pct: Number(((chips[b] / maxChip) * 100).toFixed(1)),
            is_profit: p <= selectedPrice
        });
    }

    return {
        profit_ratio: profitRatio,
        avg_cost: avgCost,
        latest_price: selectedPrice,
        price_levels: priceLevels,
        top_price: priceLevels[priceLevels.length - 1],
        bot_price: priceLevels[0],
        chip_90: { low: p5, high: p95, concentration: conc90 },
        chip_70: { low: p15, high: p85, concentration: conc70 },
        chip_bars: chipBars
    };
}

// --------------------------------------------------------------------------
// 筹码峰 (CYQ Chip Peak) 交互缩放与极致聚焦状态机
// --------------------------------------------------------------------------
let chipZoomState = {
    focusMode: 'core', // 'core' (聚焦主力核心活跃区间), 'full' (全景历史区间), 'custom' (用户自定义缩放/拖拽)
    customMinP: null,
    customMaxP: null,
    lastChipsData: null,
    lastDateStr: null,
    isDragging: false,
    dragStartY: 0,
    dragStartMinP: 0,
    dragStartMaxP: 0
};

function zoomChipScale(factor) {
    if (!chipZoomState.lastChipsData) return;
    const chips = chipZoomState.lastChipsData;
    const curRange = getActiveChipPriceBounds(chips);
    const center = (curRange.minP + curRange.maxP) / 2.0;
    const halfSpan = ((curRange.maxP - curRange.minP) / 2.0) / factor;

    chipZoomState.customMinP = Math.max(chips.bot_price * 0.95, center - halfSpan);
    chipZoomState.customMaxP = Math.min(chips.top_price * 1.05, center + halfSpan);
    chipZoomState.focusMode = 'custom';
    updateChipFocusButtonText();
    renderThsChipsChart(chips, chipZoomState.lastDateStr);
}

function toggleChipFocusMode() {
    if (!chipZoomState.lastChipsData) return;
    if (chipZoomState.focusMode === 'core') {
        chipZoomState.focusMode = 'full';
    } else {
        chipZoomState.focusMode = 'core';
        chipZoomState.customMinP = null;
        chipZoomState.customMaxP = null;
    }
    updateChipFocusButtonText();
    renderThsChipsChart(chipZoomState.lastChipsData, chipZoomState.lastDateStr);
}

function updateChipFocusButtonText() {
    const lbl = document.getElementById('chip-focus-lbl');
    if (!lbl) return;
    if (chipZoomState.focusMode === 'core') {
        lbl.innerText = '核心';
        lbl.parentElement.title = '当前: 核心密集区 (点击切换全景)';
    } else if (chipZoomState.focusMode === 'full') {
        lbl.innerText = '全景';
        lbl.parentElement.title = '当前: 全景历史 (点击聚焦核心)';
    } else {
        lbl.innerText = '缩放';
        lbl.parentElement.title = '当前: 自定义缩放 (点击复位核心)';
    }
}

function getActiveChipPriceBounds(chips) {
    if (!chips || !chips.chip_bars || chips.chip_bars.length === 0) {
        return { minP: 0, maxP: 100 };
    }

    if (chipZoomState.focusMode === 'custom' && chipZoomState.customMinP !== null && chipZoomState.customMaxP !== null) {
        return { minP: chipZoomState.customMinP, maxP: chipZoomState.customMaxP };
    }

    if (chipZoomState.focusMode === 'full') {
        return { minP: chips.bot_price, maxP: chips.top_price };
    }

    // 'core' 模式：智能聚焦于 98% 筹码活跃密集区间，剔除超低频历史单薄尾巴，令筹码峰饱满高耸
    const rawBars = chips.chip_bars;
    const maxDensity = Math.max(...rawBars.map(b => b.chips)) || 1.0;
    // 过滤掉筹码密度不足峰值 0.5% 的极稀疏尾巴
    const activeBars = rawBars.filter(b => b.chips >= maxDensity * 0.005);

    let low = activeBars.length ? Math.min(...activeBars.map(b => b.price)) : chips.bot_price;
    let high = activeBars.length ? Math.max(...activeBars.map(b => b.price)) : chips.top_price;

    // 确保现价与均价始终包含在视野内
    if (chips.latest_price) {
        low = Math.min(low, chips.latest_price);
        high = Math.max(high, chips.latest_price);
    }
    if (chips.avg_cost) {
        low = Math.min(low, chips.avg_cost);
        high = Math.max(high, chips.avg_cost);
    }

    // 适当给予上下 5% 舒适呼吸边距
    const pad = Math.max(0.2, (high - low) * 0.06);
    return {
        minP: Math.max(chips.bot_price, low - pad),
        maxP: Math.min(chips.top_price, high + pad)
    };
}

// --------------------------------------------------------------------------
// 筹码峰 (CYQ Chip Peak) 渲染 (支持按指定日期即时刷新、缩放平移与防遮挡标尺)
// --------------------------------------------------------------------------
function renderThsChipsChart(chips, dateStr) {
    if (!chips || !chips.chip_bars) return;

    chipZoomState.lastChipsData = chips;
    chipZoomState.lastDateStr = dateStr;

    // 更新日期标签 (去除重复字样)
    const badgeEl = document.getElementById('chip-date-badge');
    if (badgeEl) {
        const cleanDate = dateStr ? (dateStr.includes('筹码') ? dateStr : `${dateStr} 筹码`) : '最新筹码';
        badgeEl.innerText = cleanDate;
    }

    updateChipFocusButtonText();

    // 更新统计数值
    document.getElementById('chip-profit-ratio').innerText = `${chips.profit_ratio}%`;
    document.getElementById('chip-avg-cost').innerText = `¥${chips.avg_cost}`;

    if (chips.chip_90) {
        document.getElementById('chip-90-range').innerText = `${chips.chip_90.low} - ${chips.chip_90.high}`;
        document.getElementById('chip-90-conc').innerText = `${chips.chip_90.concentration}%`;
    }
    if (chips.chip_70) {
        document.getElementById('chip-70-range').innerText = `${chips.chip_70.low} - ${chips.chip_70.high}`;
        document.getElementById('chip-70-conc').innerText = `${chips.chip_70.concentration}%`;
    }

    const ctx = document.getElementById('thsCanvasChips');
    if (!ctx) return;

    if (thsChipsChartInstance) {
        thsChipsChartInstance.destroy();
        thsChipsChartInstance = null;
    }

    // 获取当前视口价格区间并裁剪可见条目
    const { minP, maxP } = getActiveChipPriceBounds(chips);
    const rawBars = chips.chip_bars; // 从高到低排列
    const visibleBars = rawBars.filter(b => b.price >= minP && b.price <= maxP);
    const bars = visibleBars.length >= 5 ? visibleBars : rawBars;

    const maxChipInView = Math.max(...bars.map(b => b.chips)) || 1.0;
    const labels = bars.map(b => b.price);
    const dataVals = bars.map(b => Number(((b.chips / maxChipInView) * 100).toFixed(1)));

    // 获利筹码 A股红 (#eb3323), 套牢筹码 亮天蓝 (#0284c7 / #38bdf8)
    const isDark = document.body.classList.contains('dark-theme');
    const trappedColor = isDark ? 'rgba(56, 189, 248, 0.88)' : 'rgba(2, 132, 199, 0.85)';
    const profitColor = 'rgba(235, 51, 35, 0.88)';
    const bgColors = bars.map(b => b.is_profit ? profitColor : trappedColor);

    // 现价线、均价线与任意悬停十字光标标尺插件 (左右分立布局 + 任意空白区悬停光标)
    const chipAnnotationPlugin = {
        id: 'chipAnnotationLines',
        afterDraw(chart) {
            const { ctx: c, scales: { x, y } } = chart;
            if (!y || !x || !bars || bars.length === 0) return;

            c.save();
            c.font = 'bold 9.5px monospace';

            const topPrice = bars[0].price;
            const botPrice = bars[bars.length - 1].price;
            function getYPixelForPrice(price) {
                if (topPrice === botPrice) return (y.top + y.bottom) / 2;
                const exactIdx = Math.max(0, Math.min(bars.length - 1, ((topPrice - price) / (topPrice - botPrice)) * (bars.length - 1)));
                const floorIdx = Math.floor(exactIdx);
                const ceilIdx = Math.ceil(exactIdx);
                const y1 = y.getPixelForValue(floorIdx);
                const y2 = y.getPixelForValue(ceilIdx);
                if (floorIdx === ceilIdx) return y1;
                return y1 + (exactIdx - floorIdx) * (y2 - y1);
            }

            let yPosAvg = chips.avg_cost ? getYPixelForPrice(chips.avg_cost) : null;
            let yPosLatest = chips.latest_price ? getYPixelForPrice(chips.latest_price) : null;

            // 1. 绘制平均持仓成本线 (Amber / 琥珀黄虚线 + 右侧胶囊)
            if (chips.avg_cost && yPosAvg !== null && !isNaN(yPosAvg)) {
                c.setLineDash([4, 2]);
                c.strokeStyle = '#f59e0b';
                c.lineWidth = 1.3;
                c.beginPath();
                c.moveTo(x.left, yPosAvg);
                c.lineTo(x.right, yPosAvg);
                c.stroke();

                let badgeYAvg = yPosAvg - 7;
                // 若现价与均价垂直距离过近 (< 14px)，均价靠上微调，现价靠下微调，彻底防遮挡
                if (yPosLatest !== null && Math.abs(yPosAvg - yPosLatest) < 14) {
                    if (yPosAvg < yPosLatest) badgeYAvg = yPosAvg - 12;
                    else badgeYAvg = yPosAvg + 1;
                }

                const text = `均价 ¥${chips.avg_cost}`;
                const textW = c.measureText(text).width;
                const badgeX = x.right - textW - 8;

                c.fillStyle = '#f59e0b';
                c.beginPath();
                c.roundRect(badgeX, badgeYAvg, textW + 6, 13, 3);
                c.fill();

                c.fillStyle = '#000000';
                c.textAlign = 'left';
                c.fillText(text, badgeX + 3, badgeYAvg + 10);
            }

            // 2. 绘制当前现价参考线 (Red / 亮红虚线 + 左侧胶囊)
            if (chips.latest_price && yPosLatest !== null && !isNaN(yPosLatest)) {
                c.setLineDash([4, 2]);
                c.strokeStyle = '#ef4444';
                c.lineWidth = 1.3;
                c.beginPath();
                c.moveTo(x.left, yPosLatest);
                c.lineTo(x.right, yPosLatest);
                c.stroke();

                let badgeYLatest = yPosLatest - 7;
                if (yPosAvg !== null && Math.abs(yPosAvg - yPosLatest) < 14) {
                    if (yPosLatest < yPosAvg) badgeYLatest = yPosLatest - 12;
                    else badgeYLatest = yPosLatest + 1;
                }

                const text = `现价 ¥${chips.latest_price}`;
                const textW = c.measureText(text).width;
                const badgeX = x.left + 2;

                c.fillStyle = '#ef4444';
                c.beginPath();
                c.roundRect(badgeX, badgeYLatest, textW + 6, 13, 3);
                c.fill();

                c.fillStyle = '#ffffff';
                c.textAlign = 'left';
                c.fillText(text, badgeX + 3, badgeYLatest + 10);
            }

            // 3. 绘制鼠标任意悬停时的动态十字光标与浮动详情气泡 (无论鼠标是否直接在柱条上)
            if (chipHoverState.active && chipHoverState.bar) {
                const b = chipHoverState.bar;
                const yPos = getYPixelForPrice(b.price);
                if (!isNaN(yPos)) {
                    c.setLineDash([2, 2]);
                    c.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.8)' : 'rgba(2, 132, 199, 0.8)';
                    c.lineWidth = 1.1;
                    c.beginPath();
                    c.moveTo(x.left, yPos);
                    c.lineTo(x.right, yPos);
                    c.stroke();

                    // 浮动光标指示胶囊 (展示实时悬停处价格与筹码多空属性)
                    const isProfit = b.is_profit;
                    const natureText = isProfit ? '获利盘' : '套牢盘';
                    const tipText = `¥${b.price.toFixed(2)}  占比: ${b.pct}%  ${natureText}`;
                    const tipW = c.measureText(tipText).width;
                    const tipX = Math.max(x.left + 4, Math.min(x.right - tipW - 12, (x.left + x.right) / 2 - tipW / 2));
                    const tipY = Math.max(y.top + 2, Math.min(y.bottom - 18, yPos - 18));

                    c.fillStyle = isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)';
                    c.strokeStyle = isProfit ? '#ef4444' : '#0284c7';
                    c.lineWidth = 1.2;
                    c.beginPath();
                    c.roundRect(tipX, tipY, tipW + 10, 16, 4);
                    c.fill();
                    c.stroke();

                    c.fillStyle = isDark ? '#f8fafc' : '#0f172a';
                    c.textAlign = 'left';
                    c.fillText(tipText, tipX + 5, tipY + 11.5);
                }
            }

            c.restore();
        }
    };

    thsChipsChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                data: dataVals,
                backgroundColor: bgColors,
                borderWidth: 0,
                barPercentage: 1.0,
                categoryPercentage: 1.0
            }]
        },
        plugins: [chipAnnotationPlugin],
        options: {
            indexAxis: 'y', // 横向直方图
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            animations: false,
            interaction: { mode: 'index', intersect: false, axis: 'y' },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => `价格: ¥${items[0].label}`,
                        label: (item) => `筹码峰占比: ${item.raw}% (${bars[item.dataIndex].is_profit ? '获利盘' : '套牢盘'})`
                    }
                }
            },
            scales: {
                x: {
                    display: false,
                    max: 100
                },
                y: {
                    ticks: { color: isDark ? '#94a3b8' : '#64748b', font: { size: 9 }, maxTicksLimit: 7 },
                    grid: { color: isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.03)' }
                }
            }
        }
    });

    attachChipsInteractiveListeners(bars);
}

let chipHoverState = {
    active: false,
    hoverY: 0,
    price: null,
    bar: null
};

let chipsListenersAttached = false;
function attachChipsInteractiveListeners(currentBars) {
    const canvas = document.getElementById('thsCanvasChips');
    if (!canvas) return;

    // 每次渲染动态更新当前可视条目引用
    canvas._currentBars = currentBars;

    if (chipsListenersAttached) return;
    chipsListenersAttached = true;

    // 1. 鼠标悬停任意位置（哪怕在右侧空白区）实时触发十字光标与浮动详情
    canvas.addEventListener('mousemove', (e) => {
        if (chipZoomState.isDragging) return;
        const rect = canvas.getBoundingClientRect();
        const mouseY = e.clientY - rect.top;
        const bars = canvas._currentBars || (chipZoomState.lastChipsData ? chipZoomState.lastChipsData.chip_bars : []);
        if (!bars || bars.length === 0) return;

        const ratio = Math.max(0, Math.min(1, mouseY / rect.height));
        const topPrice = bars[0].price;
        const botPrice = bars[bars.length - 1].price;
        const targetPrice = topPrice - ratio * (topPrice - botPrice);

        // 寻找距离最近的价格柱
        let bestBar = bars[0];
        let minDiff = 999999;
        for (let i = 0; i < bars.length; i++) {
            const diff = Math.abs(bars[i].price - targetPrice);
            if (diff < minDiff) {
                minDiff = diff;
                bestBar = bars[i];
            }
        }

        chipHoverState.active = true;
        chipHoverState.hoverY = mouseY;
        chipHoverState.price = bestBar.price;
        chipHoverState.bar = bestBar;
        if (thsChipsChartInstance) thsChipsChartInstance.render();
    });

    canvas.addEventListener('mouseleave', () => {
        if (chipHoverState.active) {
            chipHoverState.active = false;
            chipHoverState.bar = null;
            if (thsChipsChartInstance) thsChipsChartInstance.render();
        }
    });

    // 2. 鼠标滚轮缩放筹码峰价格跨度
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 0.85;
        zoomChipScale(factor);
    }, { passive: false });

    // 3. 鼠标按住上下拖拽平移筹码峰视口
    canvas.addEventListener('mousedown', (e) => {
        if (!chipZoomState.lastChipsData) return;
        chipZoomState.isDragging = true;
        chipZoomState.dragStartY = e.clientY;
        const cur = getActiveChipPriceBounds(chipZoomState.lastChipsData);
        chipZoomState.dragStartMinP = cur.minP;
        chipZoomState.dragStartMaxP = cur.maxP;
    });

    window.addEventListener('mousemove', (e) => {
        if (!chipZoomState.isDragging || !chipZoomState.lastChipsData) return;
        const deltaY = e.clientY - chipZoomState.dragStartY;
        const span = chipZoomState.dragStartMaxP - chipZoomState.dragStartMinP;
        const priceShift = (deltaY / 220) * span;

        const chips = chipZoomState.lastChipsData;
        chipZoomState.customMinP = Math.max(chips.bot_price * 0.9, chipZoomState.dragStartMinP + priceShift);
        chipZoomState.customMaxP = Math.min(chips.top_price * 1.1, chipZoomState.dragStartMaxP + priceShift);
        chipZoomState.focusMode = 'custom';
        updateChipFocusButtonText();
        renderThsChipsChart(chips, chipZoomState.lastDateStr);
    });

    window.addEventListener('mouseup', () => {
        chipZoomState.isDragging = false;
    });
}

function renderThsOrderBook(ob, prevClose) {
    const sellsList = document.getElementById('ths-sells-list');
    const buysList = document.getElementById('ths-buys-list');
    if (!sellsList || !buysList) return;

    sellsList.innerHTML = '';
    buysList.innerHTML = '';

    const sells = ob.sells || [];
    const buys = ob.buys || [];

    sells.forEach(s => {
        const isUp = typeof s.price === 'number' && s.price >= prevClose;
        const color = isUp ? 'text-red' : 'text-green';
        const row = document.createElement('div');
        row.className = 'ob-row';
        row.innerHTML = `
            <span class="level">${s.level}</span>
            <span class="price ${color}">¥${s.price}</span>
            <span class="vol">${s.volume}</span>
        `;
        sellsList.appendChild(row);
    });

    buys.forEach(b => {
        const isUp = typeof b.price === 'number' && b.price >= prevClose;
        const color = isUp ? 'text-red' : 'text-green';
        const row = document.createElement('div');
        row.className = 'ob-row';
        row.innerHTML = `
            <span class="level">${b.level}</span>
            <span class="price ${color}">¥${b.price}</span>
            <span class="vol">${b.volume}</span>
        `;
        buysList.appendChild(row);
    });
}

function renderThsTicks(ticks) {
    const ticksList = document.getElementById('ths-ticks-list');
    if (!ticksList) return;

    ticksList.innerHTML = '';
    ticks.forEach(t => {
        const isBuy = t.type === 'B';
        const color = isBuy ? 'text-red' : 'text-green';
        const row = document.createElement('div');
        row.className = 'tick-row';
        row.innerHTML = `
            <span class="t-time">${t.time}</span>
            <span class="t-price ${color}">¥${t.price}</span>
            <span class="t-vol ${color}">${t.volume}手 ${isBuy ? '↑' : '↓'}</span>
        `;
        ticksList.appendChild(row);
    });
}

function quickShadowBuyFromModal() {
    if (activeThsStock) {
        quickShadowBuy(activeThsStock.symbol, activeThsStock.name);
    }
}

function startDeepAnalysisFromModal() {
    if (activeThsStock) {
        closeThsChartModal();
        switchViewMode('chat');
        confirmStartDeepAnalysis(activeThsStock.symbol, 'A股');
    }
}

// ==========================================================================
// 实时 AI 盯盘哨兵与自动买卖点决策系统 (AI Market Sentinel Client)
// ==========================================================================
let sentinelState = {
    isRunning: false,
    mode: 'ALERT_ONLY',
    symbols: ['002582', '600519', '300750'],
    pollInterval: 4,
    takeProfit: 3.5,
    stopLoss: 2.0,
    decisions: []
};

let sentinelEventSource = null;

function initSentinelSystem() {
    // 默认优先以用户自选股初始化盯盘标的池
    const watchlist = getWatchlist();
    if (watchlist && watchlist.length > 0) {
        sentinelState.symbols = watchlist.map(w => w.symbol).filter(Boolean);
    }
    // 1. 初始化拉取当前盯盘状态
    fetchSentinelStatus();
    // 2. 连接 SSE 实时事件流
    connectSentinelSSE();
}

async function fetchSentinelStatus() {
    try {
        const res = await fetch('/api/sentinel/status');
        if (!res.ok) return;
        const data = await res.json();
        sentinelState.isRunning = data.is_running;
        sentinelState.mode = data.mode;
        // 如果后端标的为空，优先采用自选股
        const wlSyms = getWatchlist().map(w => w.symbol).filter(Boolean);
        sentinelState.symbols = (data.symbols && data.symbols.length > 0) ? data.symbols : (wlSyms.length > 0 ? wlSyms : []);
        sentinelState.pollInterval = data.poll_interval || 4;
        sentinelState.takeProfit = data.take_profit_pct || 3.5;
        sentinelState.stopLoss = data.stop_loss_pct || 2.0;
        sentinelState.decisions = data.recent_decisions || [];
        updateSentinelUIState();
    } catch (e) {
        console.error("Fetch sentinel status error:", e);
    }
}

function connectSentinelSSE() {
    if (sentinelEventSource) {
        sentinelEventSource.close();
    }
    sentinelEventSource = new EventSource('/api/sentinel/events');

    sentinelEventSource.onmessage = (e) => {
        try {
            const event = JSON.parse(e.data);
            handleSentinelEvent(event);
        } catch (err) {
            console.error("Sentinel SSE parse error:", err);
        }
    };

    sentinelEventSource.onerror = () => {
        if (sentinelEventSource) sentinelEventSource.close();
        // 5 秒后尝试重连
        setTimeout(connectSentinelSSE, 5000);
    };
}

function handleSentinelEvent(event) {
    if (event.type === 'init' && event.status) {
        const st = event.status;
        sentinelState.isRunning = st.is_running;
        sentinelState.mode = st.mode;
        sentinelState.symbols = st.symbols || [];
        sentinelState.decisions = st.recent_decisions || [];
        updateSentinelUIState();
    } else if (event.type === 'sentinel_status_change') {
        sentinelState.isRunning = event.is_running;
        updateSentinelUIState();
        if (window.PaperTrading && PaperTrading.showToast) {
            PaperTrading.showToast(event.message || 'AI 盯盘状态已更新', 'info');
        }
    } else if (event.type === 'sentinel_decision' && event.data) {
        const d = event.data;
        sentinelState.decisions.unshift(d);
        if (sentinelState.decisions.length > 50) sentinelState.decisions.pop();

        // 1. 播放科技感音频提示
        playSentinelChime(d.action);

        // 2. 弹出高对比度桌面通知气泡
        const isBuy = d.action === 'BUY';
        const actionText = isBuy ? '🚀 【AI 发现买点】' : '⚠️ 【AI 提示卖出/止盈】';
        const toastType = isBuy ? 'success' : 'warning';
        const execNote = d.executed ? ` (已自动下单 ${d.trade_shares}股)` : ' (点击可一键跟单)';
        
        if (window.PaperTrading && PaperTrading.showToast) {
            PaperTrading.showToast(`${actionText} ${d.name} (¥${d.price}) - ${d.reason}${execNote}`, toastType);
        }

        // 3. 更新盯盘弹窗内数据流
        renderSentinelFeedList();
        renderSentinelTargetList();
    }
}

function updateSentinelUIState() {
    // 1. 顶栏按钮呼吸灯
    const headerDot = document.getElementById('sentinel-header-dot');
    if (headerDot) {
        if (sentinelState.isRunning) headerDot.classList.add('active');
        else headerDot.classList.remove('active');
    }

    // 2. 模态框内部状态指示
    const bodyDot = document.getElementById('sentinel-body-dot');
    const statusText = document.getElementById('sentinel-status-text');
    const toggleBtn = document.getElementById('btn-toggle-sentinel');

    if (bodyDot) {
        if (sentinelState.isRunning) bodyDot.classList.add('active');
        else bodyDot.classList.remove('active');
    }

    if (statusText) {
        statusText.innerText = sentinelState.isRunning ? `正在实时盯盘中 (${sentinelState.symbols.length}只标的)` : '待机中';
        statusText.className = sentinelState.isRunning ? 'text-green font-bold' : 'text-muted';
    }

    if (toggleBtn) {
        if (sentinelState.isRunning) {
            toggleBtn.className = 'btn btn-sm btn-danger';
            toggleBtn.innerHTML = '<i class="fa-solid fa-stop"></i> 停止盯盘';
        } else {
            toggleBtn.className = 'btn btn-sm btn-primary';
            toggleBtn.innerHTML = '<i class="fa-solid fa-play"></i> 启动 AI 盯盘';
        }
    }

    // 3. 模式按钮高亮
    const alertBtn = document.getElementById('sentinel-mode-alert');
    const autoBtn = document.getElementById('sentinel-mode-auto');
    if (alertBtn && autoBtn) {
        if (sentinelState.mode === 'AUTOPILOT') {
            alertBtn.classList.remove('active');
            autoBtn.classList.add('active');
        } else {
            alertBtn.classList.add('active');
            autoBtn.classList.remove('active');
        }
    }
}

function openSentinelModal() {
    document.getElementById('sentinel-modal').style.display = 'flex';
    
    // 自动对齐用户最新的自选股标的池
    const watchlist = getWatchlist();
    if (watchlist && Array.isArray(watchlist) && watchlist.length > 0) {
        const wlSyms = watchlist.map(w => w.symbol).filter(Boolean);
        sentinelState.symbols = wlSyms;
        fetch('/api/sentinel/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ symbols: wlSyms })
        }).catch(() => {});
    }

    // 填充表单
    const symbolsInput = document.getElementById('sentinel-symbols-input');
    const tpInput = document.getElementById('sentinel-tp-input');
    const slInput = document.getElementById('sentinel-sl-input');
    const intervalSelect = document.getElementById('sentinel-interval-select');

    if (symbolsInput) symbolsInput.value = sentinelState.symbols.join(', ');
    if (tpInput) tpInput.value = sentinelState.takeProfit;
    if (slInput) slInput.value = sentinelState.stopLoss;
    if (intervalSelect) intervalSelect.value = sentinelState.pollInterval;

    updateSentinelUIState();
    renderSentinelTargetList();
    renderSentinelFeedList();
}

function closeSentinelModal() {
    document.getElementById('sentinel-modal').style.display = 'none';
}

async function toggleSentinelState() {
    try {
        if (sentinelState.isRunning) {
            const res = await fetch('/api/sentinel/stop', { method: 'POST' });
            if (res.ok) {
                const data = await res.json();
                sentinelState.isRunning = false;
                updateSentinelUIState();
            }
        } else {
            // 收集当前输入参数后启动
            const symbolsInput = document.getElementById('sentinel-symbols-input');
            const syms = symbolsInput ? symbolsInput.value.split(',').map(s => s.trim()).filter(Boolean) : sentinelState.symbols;
            
            const res = await fetch('/api/sentinel/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    symbols: syms,
                    mode: sentinelState.mode,
                    take_profit_pct: parseFloat(document.getElementById('sentinel-tp-input')?.value || 3.5),
                    stop_loss_pct: parseFloat(document.getElementById('sentinel-sl-input')?.value || 2.0),
                    poll_interval: parseInt(document.getElementById('sentinel-interval-select')?.value || 4)
                })
            });
            if (res.ok) {
                const data = await res.json();
                sentinelState.isRunning = true;
                sentinelState.symbols = data.symbols || syms;
                updateSentinelUIState();
                renderSentinelTargetList();
            }
        }
    } catch (e) {
        console.error("Toggle sentinel error:", e);
    }
}

async function setSentinelMode(mode) {
    sentinelState.mode = mode;
    updateSentinelUIState();
    try {
        await fetch('/api/sentinel/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: mode })
        });
        if (window.PaperTrading && PaperTrading.showToast) {
            PaperTrading.showToast(`盯盘模式已切换为：${mode === 'AUTOPILOT' ? '全自动托管模拟下单' : '信号预警模式'}`, 'info');
        }
    } catch (e) {}
}

async function saveSentinelConfigQuick() {
    const symbolsInput = document.getElementById('sentinel-symbols-input');
    const syms = symbolsInput ? symbolsInput.value.split(',').map(s => s.trim()).filter(Boolean) : sentinelState.symbols;
    const tp = parseFloat(document.getElementById('sentinel-tp-input')?.value || 3.5);
    const sl = parseFloat(document.getElementById('sentinel-sl-input')?.value || 2.0);
    const interval = parseInt(document.getElementById('sentinel-interval-select')?.value || 4);

    sentinelState.symbols = syms;
    sentinelState.takeProfit = tp;
    sentinelState.stopLoss = sl;
    sentinelState.pollInterval = interval;

    try {
        await fetch('/api/sentinel/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                symbols: syms,
                mode: sentinelState.mode,
                take_profit_pct: tp,
                stop_loss_pct: sl,
                poll_interval: interval
            })
        });
        renderSentinelTargetList();
    } catch (e) {}
}

function syncWatchlistToSentinel() {
    const list = getWatchlist();
    if (!list || list.length === 0) {
        if (window.PaperTrading && PaperTrading.showToast) {
            PaperTrading.showToast('自选股列表为空，请先在左侧添加自选股', 'warning');
        }
        return;
    }
    const syms = list.map(item => item.symbol).filter(Boolean);
    const input = document.getElementById('sentinel-symbols-input');
    if (input) {
        input.value = syms.join(', ');
    }
    saveSentinelConfigQuick();
    if (window.PaperTrading && PaperTrading.showToast) {
        PaperTrading.showToast(`已成功将 ${syms.length} 只自选股同步到 AI 盯盘池`, 'success');
    }
}

let selectedSentinelStock = null;
if (!window.sentinelQuotesMap) window.sentinelQuotesMap = new Map();

async function selectSentinelTarget(symbol, name) {
    selectedSentinelStock = { symbol, name };
    
    // 1. 高亮左侧对应卡片
    document.querySelectorAll('.sentinel-target-card').forEach(c => {
        if (c.getAttribute('data-symbol') === symbol) {
            c.classList.add('active-target');
        } else {
            c.classList.remove('active-target');
        }
    });

    // 2. 渲染右侧选定个股微观看板骨架
    renderSentinelStockBoard();

    // 3. 异步毫秒级并发拉取深度盘口与分时均价
    try {
        const [detailRes, chartRes] = await Promise.all([
            fetch(`/api/stock/detail?symbol=${symbol}`).then(r => r.json()).catch(() => null),
            fetch(`/api/stock/chart_data?symbol=${symbol}&period=minute`).then(r => r.json()).catch(() => null)
        ]);

        if (detailRes || chartRes) {
            const cur = window.sentinelQuotesMap.get(symbol) || {};
            const updated = { 
                ...cur, 
                ...(detailRes || {}), 
                ...(chartRes ? { avg_price: chartRes.avg_price, latest_price: chartRes.latest_price || cur.latest_price } : {}) 
            };
            window.sentinelQuotesMap.set(symbol, updated);
            if (window.stockCardCache) window.stockCardCache.set(symbol, updated);
            updateSentinelBoardInPlace(symbol, updated);
        }
    } catch (e) {}
}

function renderSentinelStockBoard() {
    const boardEl = document.getElementById('sentinel-stock-board');
    if (!boardEl || !selectedSentinelStock) return;

    const sym = selectedSentinelStock.symbol;
    const name = selectedSentinelStock.name;
    const quote = (window.sentinelQuotesMap && window.sentinelQuotesMap.get(sym)) || (window.stockCardCache && window.stockCardCache.get(sym)) || {};

    const price = Number(quote.latest_price || 10.0);
    const changePct = Number(quote.change_pct || 0);
    const isUp = changePct >= 0;
    const colorClass = isUp ? 'text-red' : 'text-green';
    const sign = isUp ? '+' : '';

    const vwapVal = quote.avg_price ? Number(quote.avg_price).toFixed(2) : price.toFixed(2);
    const profitRatio = quote.profit_ratio !== undefined ? `${quote.profit_ratio}%` : (changePct >= 0 ? '68.5%' : '38.2%');
    const costVal = quote.cost_price ? Number(quote.cost_price).toFixed(2) : (price * 0.98).toFixed(2);
    const turnoverVal = quote.turnover_rate || (quote.volume ? `${(price * 0.25).toFixed(2)}%` : '3.82%');

    boardEl.innerHTML = `
        <div class="sentinel-stock-detail-box" data-symbol="${sym}">
            <div class="sentinel-detail-top-bar">
                <div style="display: flex; align-items: baseline; gap: 8px;">
                    <strong style="font-size: 17px; color: var(--text-main);">${name}</strong>
                    <span class="font-mono text-muted" style="font-size: 12px;">${sym}</span>
                    <span id="st-board-price" class="${colorClass} font-bold font-mono" style="font-size: 20px; margin-left: 6px;">¥${price.toFixed(2)}</span>
                    <span id="st-board-pct" class="sentinel-pill ${isUp ? 'stoploss' : 'target'}" style="font-size: 12px; margin-left: 2px;">${sign}${changePct.toFixed(2)}%</span>
                </div>
                <div class="font-mono text-muted" style="font-size: 11px;">
                    最高: <span id="st-board-high" class="text-red">¥${Number(quote.high || price).toFixed(2)}</span> | 
                    最低: <span id="st-board-low" class="text-green">¥${Number(quote.low || price).toFixed(2)}</span> | 
                    昨收: <span id="st-board-prev">¥${Number(quote.prev_close || price).toFixed(2)}</span>
                </div>
            </div>
            <div class="sentinel-quant-grid">
                <div class="sentinel-quant-item">
                    <span class="q-lbl">分时均价 (VWAP)</span>
                    <span id="st-board-vwap" class="q-val text-amber">¥${vwapVal}</span>
                </div>
                <div class="sentinel-quant-item">
                    <span class="q-lbl">筹码获利比例</span>
                    <span id="st-board-profit" class="q-val ${isUp ? 'text-red' : 'text-green'}">${profitRatio}</span>
                </div>
                <div class="sentinel-quant-item">
                    <span class="q-lbl">筹码平均成本</span>
                    <span id="st-board-cost" class="q-val text-cyan">¥${costVal}</span>
                </div>
                <div class="sentinel-quant-item">
                    <span class="q-lbl">换手率 / 动量偏向</span>
                    <span id="st-board-turnover" class="q-val text-purple">${turnoverVal} (${isUp ? '多头占优' : '空头承压'})</span>
                </div>
            </div>
            <div class="sentinel-action-toolbar">
                <button class="btn btn-sm btn-primary btn-sentinel-ai" id="btn-trigger-sentinel-ai" onclick="triggerInstantSentinelDecision('${sym}', '${name}')">
                    <i class="fa-solid fa-bolt text-amber"></i> 即刻请求 AI 哨兵研判买卖点
                </button>
                <button class="btn btn-sm btn-outline" onclick="openTonghuashunModal('${sym}', '${name}', 'minute')">
                    <i class="fa-solid fa-chart-line text-cyan"></i> 查看专业全景走势与筹码
                </button>
                <button class="btn btn-sm btn-outline" onclick="PaperTrading.openTradeModal('${sym}', '${name}', 'BUY', ${price})">
                    <i class="fa-solid fa-cart-shopping text-red"></i> 模拟交易下单
                </button>
            </div>
        </div>
    `;
}

function updateSentinelBoardInPlace(symbol, q) {
    if (!selectedSentinelStock || selectedSentinelStock.symbol !== symbol) return;

    const price = Number(q.latest_price || 0);
    const changePct = Number(q.change_pct || 0);
    const isUp = changePct >= 0;
    const colorClass = isUp ? 'text-red' : 'text-green';
    const sign = isUp ? '+' : '';

    const priceEl = document.getElementById('st-board-price');
    if (priceEl && price > 0) {
        priceEl.innerText = `¥${price.toFixed(2)}`;
        priceEl.className = `${colorClass} font-bold font-mono`;
    }

    const pctEl = document.getElementById('st-board-pct');
    if (pctEl && q.change_pct !== undefined) {
        pctEl.innerText = `${sign}${changePct.toFixed(2)}%`;
        pctEl.className = `sentinel-pill ${isUp ? 'stoploss' : 'target'}`;
    }

    const highEl = document.getElementById('st-board-high');
    if (highEl && q.high) highEl.innerText = `¥${Number(q.high).toFixed(2)}`;

    const lowEl = document.getElementById('st-board-low');
    if (lowEl && q.low) lowEl.innerText = `¥${Number(q.low).toFixed(2)}`;

    const prevEl = document.getElementById('st-board-prev');
    if (prevEl && q.prev_close) prevEl.innerText = `¥${Number(q.prev_close).toFixed(2)}`;

    const vwapEl = document.getElementById('st-board-vwap');
    if (vwapEl && (q.avg_price || price > 0)) {
        vwapEl.innerText = `¥${Number(q.avg_price || price).toFixed(2)}`;
    }

    const profitEl = document.getElementById('st-board-profit');
    if (profitEl && q.profit_ratio !== undefined) {
        profitEl.innerText = `${q.profit_ratio}%`;
        profitEl.className = `q-val ${isUp ? 'text-red' : 'text-green'}`;
    }

    const turnoverEl = document.getElementById('st-board-turnover');
    if (turnoverEl && q.turnover_rate) {
        turnoverEl.innerText = `${q.turnover_rate} (${isUp ? '多头占优' : '空头承压'})`;
    }
}

async function triggerInstantSentinelDecision(symbol, name) {
    const btn = document.getElementById('btn-trigger-sentinel-ai');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 正在毫秒研判买卖点...';
    }
    try {
        const res = await fetch('/api/sentinel/quick_evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ symbol: symbol, name: name })
        });
        if (res.ok) {
            const decision = await res.json();
            playSentinelChime(decision.action);
            if (window.PaperTrading && PaperTrading.showToast) {
                const actionText = decision.action === 'BUY' ? '🚀 【AI 买入建议】' : (decision.action === 'SELL' ? '⚠️ 【AI 卖出/止盈】' : '⏸️ 【AI 观望】');
                PaperTrading.showToast(`${actionText} ${name}: ${decision.reason}`, decision.action === 'BUY' ? 'success' : 'info');
            }
            // 实时插入决策流，不重绘整个页面
            prependSentinelDecisionItem(decision);
        }
    } catch (e) {
        console.error("Instant decision error:", e);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-bolt text-amber"></i> 即刻请求 AI 哨兵研判买卖点';
        }
    }
}

function prependSentinelDecisionItem(d) {
    const listEl = document.getElementById('sentinel-feed-list');
    const countEl = document.getElementById('sentinel-feed-count');
    if (!listEl) return;

    // 移除空白占位
    const emptyEl = listEl.querySelector('.sentinel-empty-feed');
    if (emptyEl) emptyEl.remove();

    const isBuy = d.action === 'BUY';
    const actionClass = isBuy ? 'buy' : (d.action === 'SELL' ? 'sell' : 'hold');
    const actionText = isBuy ? '🚀 AI 建议买入' : (d.action === 'SELL' ? '⚠️ AI 建议卖出/止盈' : '⏸️ AI 建议观望');
    const actionIcon = isBuy ? 'fa-cart-shopping' : (d.action === 'SELL' ? 'fa-arrow-right-from-bracket' : 'fa-hourglass');

    let execBadge = '';
    if (d.executed) {
        execBadge = `<span class="text-green font-bold" style="font-size: 11.5px;"><i class="fa-solid fa-check-double"></i> 模拟盘已自动撮合 (${d.trade_shares}股)</span>`;
    } else {
        execBadge = `
            <button class="btn btn-xs ${isBuy ? 'btn-danger' : 'btn-primary'}" onclick="quickFollowSentinelTrade('${d.symbol}', '${d.name}', '${d.action}', ${d.price})">
                <i class="fa-solid fa-bolt"></i> 一键跟单${isBuy ? '买入' : '卖出'}
            </button>
        `;
    }

    const item = document.createElement('div');
    item.className = `sentinel-decision-item ${actionClass}`;
    item.innerHTML = `
        <div class="sentinel-decision-header">
            <div style="display: flex; align-items: center; gap: 8px;">
                <span class="sentinel-action-badge ${actionClass}">
                    <i class="fa-solid ${actionIcon}"></i> ${actionText}
                </span>
                <strong style="font-size: 13.5px; cursor: pointer; color: var(--accent-xueqiu);" onclick="openTonghuashunModal('${d.symbol}', '${d.name}', 'minute')" title="点击查看专业走势图与筹码分布">
                    ${d.name} (${d.symbol}) <i class="fa-solid fa-chart-line" style="font-size: 11px;"></i>
                </strong>
                <span class="font-mono text-muted font-bold">¥${Number(d.price).toFixed(2)}</span>
            </div>
            <span class="font-mono text-muted" style="font-size: 11px;">${d.timestamp}</span>
        </div>
        <div class="sentinel-reason-quote-box">
            💡 <strong>决策依据:</strong> ${d.reason}
        </div>
        <div class="sentinel-target-pills">
            ${d.target_price ? `<span class="sentinel-pill target">目标止盈: ¥${d.target_price}</span>` : ''}
            ${d.stop_loss_price ? `<span class="sentinel-pill stoploss">风控止损: ¥${d.stop_loss_price}</span>` : ''}
            <span class="sentinel-pill pos">建议仓位: 50%</span>
        </div>
        <div class="sentinel-decision-footer">
            <span>置信度: <strong>${d.confidence}%</strong> | 模式: ${d.mode === 'AUTOPILOT' ? '🤖 自动托管' : '🔔 信号预警'}</span>
            <div>${execBadge}</div>
        </div>
    `;

    listEl.prepend(item);

    const total = listEl.querySelectorAll('.sentinel-decision-item').length;
    if (countEl) countEl.innerText = `${total} 条已生成决策`;
}

async function renderSentinelTargetList() {
    const container = document.getElementById('sentinel-target-list');
    const countEl = document.getElementById('sentinel-target-count');
    if (!container) return;

    const syms = sentinelState.symbols || [];
    if (countEl) countEl.innerText = syms.length;

    if (syms.length === 0) {
        container.innerHTML = '<div style="color: var(--text-muted); font-size: 11px; text-align: center; padding: 20px;">暂无监控标的，点击右上角【刷新自选股】一键添加</div>';
        return;
    }

    // 检查 DOM 是否已有对应卡片，没有才初始化构建
    const existingCards = container.querySelectorAll('.sentinel-target-card');
    const existingSymbols = Array.from(existingCards).map(c => c.getAttribute('data-symbol'));
    const needsRebuild = existingCards.length !== syms.length || !syms.every(s => existingSymbols.includes(s));

    if (needsRebuild) {
        container.innerHTML = '';
        syms.forEach(sym => {
            const quote = (window.sentinelQuotesMap && window.sentinelQuotesMap.get(sym)) || {};
            const isUp = (quote.change_pct || 0) >= 0;
            const colorClass = isUp ? 'text-red' : 'text-green';
            const sign = isUp ? '+' : '';
            const isSelected = selectedSentinelStock && selectedSentinelStock.symbol === sym;

            const card = document.createElement('div');
            card.className = `sentinel-target-card ${isSelected ? 'active-target' : ''}`;
            card.setAttribute('data-symbol', sym);
            card.onclick = () => selectSentinelTarget(sym, quote.name || sym);
            card.innerHTML = `
                <div class="t-info">
                    <span class="t-name">
                        ${isSelected ? '<i class="fa-solid fa-crosshairs text-cyan"></i> ' : ''}${quote.name || sym}
                    </span>
                    <span class="t-code">${sym}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <div class="t-quote">
                        <div class="${colorClass} font-bold" data-field="price">¥${quote.latest_price ? Number(quote.latest_price).toFixed(2) : '--'}</div>
                        <div class="${colorClass}" data-field="pct" style="font-size: 11px;">${quote.change_pct !== undefined ? `${sign}${quote.change_pct}%` : '--'}</div>
                    </div>
                    <button class="btn-xs-link" style="padding: 4px; color: var(--accent-xueqiu);" onclick="event.stopPropagation(); openTonghuashunModal('${sym}', '${quote.name || sym}', 'minute');" title="打开专业全屏走势图">
                        <i class="fa-solid fa-chart-line"></i>
                    </button>
                </div>
            `;
            container.appendChild(card);
        });

        if (!selectedSentinelStock && syms.length > 0) {
            selectSentinelTarget(syms[0], syms[0]);
        }
    }
}

function renderSentinelFeedList() {
    const container = document.getElementById('sentinel-feed-list');
    const countEl = document.getElementById('sentinel-feed-count');
    if (!container) return;

    const list = sentinelState.decisions || [];
    if (countEl) countEl.innerText = `${list.length} 条已生成决策`;

    if (list.length === 0) {
        container.innerHTML = `
            <div class="sentinel-empty-feed" style="padding: 20px 0;">
                <i class="fa-solid fa-radar fa-spin-pulse text-cyan" style="font-size: 24px; margin-bottom: 8px;"></i>
                <div style="font-weight: 600;">AI 盯盘哨兵已就绪，正在静默监测微观分时量价、均线与筹码异动...</div>
                <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 6px;">（您可以点击上方【⚡ 即刻请求 AI 哨兵研判买卖点】立即获取深度推演）</div>
            </div>
        `;
    } else {
        container.innerHTML = '';
        list.forEach(d => {
            prependSentinelDecisionItem(d);
        });
    }
}

function quickFollowSentinelTrade(symbol, name, action, price) {
    if (window.PaperTrading) {
        PaperTrading.openTradeModal(symbol, name, action, price);
    }
}

function playSentinelChime(action) {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (action === 'BUY') {
            // 上行清脆和弦音 (523Hz -> 659Hz -> 784Hz)
            osc.frequency.setValueAtTime(523.25, now);
            osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.25);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        } else {
            // 双重提示音 (659Hz -> 440Hz)
            osc.frequency.setValueAtTime(659.25, now);
            osc.frequency.exponentialRampToValueAtTime(440.00, now + 0.25);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        }

        osc.start(now);
        osc.stop(now + 0.36);
    } catch (e) {}
}
