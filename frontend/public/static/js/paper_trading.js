/**
 * static/js/paper_trading.js
 * 专业级 A 股模拟交易 (Paper Trading) 前端核心控制器
 * - 主题自适应 (雪球白 / 暗夜黑双模式无缝兼容)
 * - 卖出风控严格校验 (无持仓不可卖出，自动禁用与醒目警示)
 * - 买卖后全盘资产与持仓动态重算与即时联动
 */

window.PaperTrading = (function() {
    let state = {
        activeTrade: {
            symbol: '',
            name: '',
            price: 10.0,
            side: 'BUY',
            shares: 100,
            availableCash: 1000000.0,
            availableShares: 0,
            maxShares: 0,
            commission: 5.0,
            stampDuty: 0.0,
            totalCost: 0.0
        },
        currentTab: 'positions',
        accountOverview: null
    };

    // ----------------------------------------------------------------------
    // 0. 轻量级 Toast 提示系统
    // ----------------------------------------------------------------------
    function showToast(message, type = 'success') {
        let toast = document.getElementById('pt-global-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'pt-global-toast';
            toast.className = 'pt-toast';
            document.body.appendChild(toast);
        }
        const icon = (type === 'success') 
            ? '<i class="fa-solid fa-circle-check"></i>' 
            : '<i class="fa-solid fa-circle-exclamation"></i>';
        
        toast.className = `pt-toast ${type} show`;
        toast.innerHTML = `${icon} <span>${message}</span>`;

        setTimeout(() => {
            toast.classList.remove('show');
        }, 3200);
    }

    // ----------------------------------------------------------------------
    // 1. 下单模态框 (Trade Modal) 控制逻辑
    // ----------------------------------------------------------------------

    /**
     * 打开模拟交易下单弹窗 (0ms 瞬间极速弹出，不等待任何网络请求)
     */
    function openTradeModal(symbol, name, defaultSide = 'BUY', defaultPrice = null) {
        if (!symbol) return;
        state.activeTrade.symbol = symbol;
        state.activeTrade.name = name || symbol;
        state.activeTrade.side = defaultSide;

        // 1. 0ms 瞬间展示弹窗
        const modal = document.getElementById('paper-trade-modal');
        if (modal) {
            modal.style.display = 'flex';
        }

        let price = defaultPrice;
        if (!price || price <= 0) {
            if (window.currentStockData && window.currentStockData.latest_price) {
                price = window.currentStockData.latest_price;
            } else if (state.accountOverview && state.accountOverview.positions) {
                const p = state.accountOverview.positions.find(x => x.symbol === symbol);
                if (p && p.current_price) price = p.current_price;
            }
            if (!price || price <= 0) price = 10.0;
        }

        state.activeTrade.price = Number(Number(price || 10.0).toFixed(2));
        state.activeTrade.shares = 100;

        const elName = document.getElementById('trade-modal-name');
        const elCode = document.getElementById('trade-modal-code');
        const elPrice = document.getElementById('trade-modal-price');
        const elInputPrice = document.getElementById('trade-input-price');
        const elInputShares = document.getElementById('trade-input-shares');

        if (elName) elName.innerText = state.activeTrade.name;
        if (elCode) elCode.innerText = state.activeTrade.symbol;
        if (elPrice) elPrice.innerText = `¥${state.activeTrade.price.toFixed(2)}`;
        if (elInputPrice) elInputPrice.value = state.activeTrade.price.toFixed(2);
        if (elInputShares) elInputShares.value = 100;

        // 清除仓位比例按钮高亮
        document.querySelectorAll('.fraction-btn').forEach(btn => btn.classList.remove('active'));

        // 2. 0ms 本地立即初始化买卖状态与可用额度
        applyLocalTradeState(defaultSide);

        // 3. 异步后台静默校验与最新数据刷新 (绝不阻塞弹窗展示与用户点击)
        if (!defaultPrice) {
            fetch(`/api/stock/chart_data?symbol=${symbol}&period=minute&_t=${Date.now()}`)
                .then(r => r.ok ? r.json() : null)
                .then(d => {
                    if (d && d.latest_price && state.activeTrade.symbol === symbol) {
                        state.activeTrade.price = Number(d.latest_price.toFixed(2));
                        if (elPrice) elPrice.innerText = `¥${state.activeTrade.price.toFixed(2)}`;
                        if (elInputPrice && (Number(elInputPrice.value) === 10.0 || !defaultPrice)) {
                            elInputPrice.value = state.activeTrade.price.toFixed(2);
                        }
                        onTradeInputChange();
                    }
                }).catch(() => {});
        }

        updateTradeLimits();
    }

    function closeTradeModal() {
        const modal = document.getElementById('paper-trade-modal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    function applyLocalTradeState(side) {
        state.activeTrade.side = side;
        const buyTab = document.getElementById('trade-tab-buy');
        const sellTab = document.getElementById('trade-tab-sell');
        const submitBtn = document.getElementById('trade-submit-btn');
        const priceLabelMeta = document.getElementById('trade-price-label-meta');
        const sharesLabelMeta = document.getElementById('trade-shares-label-meta');
        const sharesInput = document.getElementById('trade-input-shares');
        const availableBadge = document.getElementById('trade-available-badge');

        const positions = (state.accountOverview && state.accountOverview.positions) || [];
        const curPos = positions.find(p => p.symbol === state.activeTrade.symbol);
        const availCash = state.accountOverview ? state.accountOverview.available_cash : 1000000;
        const availShares = curPos ? (curPos.available_shares !== undefined ? curPos.available_shares : curPos.shares) : 0;

        state.activeTrade.availableCash = availCash;
        state.activeTrade.availableShares = availShares;

        const price = state.activeTrade.price || 10.0;
        const maxBuyShares = price > 0 ? Math.floor(Math.max(0, availCash - 5) / (price * 1.0003) / 100) * 100 : 0;
        state.activeTrade.maxShares = (side === 'BUY') ? maxBuyShares : availShares;

        if (side === 'BUY') {
            if (buyTab) buyTab.classList.add('active');
            if (sellTab) sellTab.classList.remove('active');
            if (sharesInput) sharesInput.disabled = false;
            document.querySelectorAll('.fraction-btn').forEach(btn => btn.disabled = false);
            if (availableBadge) {
                availableBadge.innerHTML = `可用资金: ¥${availCash.toLocaleString(undefined, {minimumFractionDigits: 2})} (最多可买: ${maxBuyShares}股 / ${Math.floor(maxBuyShares/100)}手)`;
            }
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.className = 'trade-submit-btn buy';
                submitBtn.innerHTML = '<i class="fa-solid fa-cart-shopping"></i> 确认买入';
            }
            if (priceLabelMeta) priceLabelMeta.innerText = '以当前委买价或指定价下单';
            if (sharesLabelMeta) sharesLabelMeta.innerText = 'A股整手 (1手=100股)';
        } else {
            if (sellTab) sellTab.classList.add('active');
            if (buyTab) buyTab.classList.remove('active');
            if (priceLabelMeta) priceLabelMeta.innerText = '以当前委卖价或指定价下单';
            if (sharesLabelMeta) sharesLabelMeta.innerText = '最大不可超过持仓可用股数';

            if (availShares <= 0) {
                if (availableBadge) {
                    availableBadge.innerHTML = `<span style="color: #ef4444; font-weight: 700;"><i class="fa-solid fa-triangle-exclamation"></i> 当前可用持仓为 0 股 (T+1锁定中或未持仓)</span>`;
                }
                if (sharesInput) {
                    sharesInput.value = 0;
                    sharesInput.disabled = true;
                }
                document.querySelectorAll('.fraction-btn').forEach(btn => btn.disabled = true);
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.className = 'trade-submit-btn disabled';
                    submitBtn.innerHTML = '<i class="fa-solid fa-ban"></i> 当前无可用持仓不可卖出';
                }
            } else {
                if (availableBadge) {
                    availableBadge.innerHTML = `持仓可用: <strong style="color:#10b981;">${availShares} 股</strong> (最多可卖: ${availShares}股 / ${Math.floor(availShares/100)}手)`;
                }
                if (sharesInput) {
                    sharesInput.disabled = false;
                    sharesInput.value = availShares;
                }
                document.querySelectorAll('.fraction-btn').forEach(btn => btn.disabled = false);
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.className = 'trade-submit-btn sell';
                    submitBtn.innerHTML = '<i class="fa-solid fa-arrow-right-from-bracket"></i> 确认卖出';
                }
            }
        }

        onTradeInputChange();
    }

    function switchTradeSide(side) {
        applyLocalTradeState(side);
        updateTradeLimits();
    }

    function setTradeFraction(fraction, btnElement) {
        document.querySelectorAll('.fraction-btn').forEach(btn => btn.classList.remove('active'));
        if (btnElement) {
            btnElement.classList.add('active');
        }

        const price = Number(document.getElementById('trade-input-price').value) || state.activeTrade.price || 10.0;
        const side = state.activeTrade.side;
        const input = document.getElementById('trade-input-shares');
        if (!input || price <= 0) return;

        if (side === 'SELL') {
            let avail = state.activeTrade.availableShares;
            if (avail === undefined || avail === null || avail < 0) {
                const positions = (state.accountOverview && state.accountOverview.positions) || [];
                const curPos = positions.find(p => p.symbol === state.activeTrade.symbol);
                avail = curPos ? (curPos.available_shares !== undefined ? curPos.available_shares : curPos.shares) : 0;
                state.activeTrade.availableShares = avail;
            }
            if (avail <= 0) {
                showToast("当前未持有该股票或可用股数为0，无法选择卖出比例！", "error");
                input.value = 0;
                onTradeInputChange();
                return;
            }
            let target = Math.floor(avail * fraction / 100) * 100;
            if (fraction >= 1.0 || target > avail || target <= 0) {
                target = avail;
            }
            input.value = target;
        } else {
            let cash = state.activeTrade.availableCash || (state.accountOverview ? state.accountOverview.available_cash : 0);
            if (!cash || cash <= 0) {
                const badge = document.getElementById('trade-available-badge');
                if (badge) {
                    const m = badge.innerText.match(/可用资金:\s*¥?([\d,]+\.?\d*)/);
                    if (m) {
                        cash = parseFloat(m[1].replace(/,/g, '')) || 0;
                    }
                }
            }
            if (!cash || cash <= 0) cash = 1000000;
            state.activeTrade.availableCash = cash;

            const targetCash = cash * fraction;
            let target = 0;
            if (price > 0 && targetCash > 10) {
                target = Math.floor(Math.max(0, targetCash - 5) / (price * 1.0003) / 100) * 100;
            }
            input.value = target;
        }
        onTradeInputChange();
    }

    function addSharesStep(delta) {
        const input = document.getElementById('trade-input-shares');
        if (!input) return;
        if (state.activeTrade.side === 'SELL' && state.activeTrade.availableShares <= 0) {
            return;
        }
        let val = parseInt(input.value) || 0;
        val = Math.max(100, val + delta);
        if (state.activeTrade.side === 'SELL' && val > state.activeTrade.availableShares) {
            val = state.activeTrade.availableShares;
        }
        input.value = val;
        onTradeInputChange();
    }

    function onTradeInputChange() {
        const price = Number(document.getElementById('trade-input-price').value) || 0;
        const shares = parseInt(document.getElementById('trade-input-shares').value) || 0;
        const side = state.activeTrade.side;
        const symbol = state.activeTrade.symbol || '';

        state.activeTrade.price = price;
        state.activeTrade.shares = shares;

        if (price <= 0 || shares <= 0) {
            document.getElementById('trade-estimate-amount').innerText = '¥0.00';
            document.getElementById('trade-estimate-fee').innerText = '¥0.00';
            document.getElementById('trade-estimate-total').innerText = '¥0.00';
            return;
        }

        const tradeAmount = Number((price * shares).toFixed(2));
        const commission = Math.max(5.0, Number((tradeAmount * 0.00025).toFixed(2)));
        
        // 判断是否为可转债或跨境ETF免印花税品种
        const isBond = symbol.startsWith('11') || symbol.startsWith('12');
        const isEtf = symbol.startsWith('51') || symbol.startsWith('15');
        const stampDuty = (side === 'SELL' && !isBond && !isEtf) ? Number((tradeAmount * 0.0005).toFixed(2)) : 0.0;
        const totalFee = Number((commission + stampDuty).toFixed(2));
        const totalCost = (side === 'BUY') ? Number((tradeAmount + totalFee).toFixed(2)) : Number((tradeAmount - totalFee).toFixed(2));

        document.getElementById('trade-estimate-amount').innerText = `¥${tradeAmount.toLocaleString(undefined, {minimumFractionDigits: 2})}`;
        document.getElementById('trade-estimate-fee').innerText = `¥${totalFee.toFixed(2)} (佣金¥${commission.toFixed(2)}${stampDuty > 0 ? '+印花税¥'+stampDuty.toFixed(2) : ''})`;
        document.getElementById('trade-estimate-total').innerText = `¥${totalCost.toLocaleString(undefined, {minimumFractionDigits: 2})}`;
    }

    async function updateTradeLimits() {
        const symbol = state.activeTrade.symbol;
        const price = Number(document.getElementById('trade-input-price').value) || state.activeTrade.price;
        const side = state.activeTrade.side;

        try {
            const res = await fetch('/api/paper/trade/calculate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    symbol: symbol,
                    price: price,
                    side: side,
                    fraction: 1.0
                })
            });
            if (res.ok) {
                const data = await res.json();
                state.activeTrade.availableCash = data.available_cash || 0;
                state.activeTrade.maxShares = data.max_shares || 0;
                state.activeTrade.availableShares = data.available_shares || 0;

                const availableBadge = document.getElementById('trade-available-badge');
                const submitBtn = document.getElementById('trade-submit-btn');
                const sharesInput = document.getElementById('trade-input-shares');
                const lots = (data.max_lots !== undefined) ? data.max_lots : Math.floor((data.max_shares || 0) / 100);

                if (side === 'BUY') {
                    if (availableBadge) {
                        availableBadge.innerHTML = `可用资金: ¥${data.available_cash.toLocaleString(undefined, {minimumFractionDigits: 2})} (最多可买: ${data.max_shares}股 / ${lots}手)`;
                    }
                    if (sharesInput) sharesInput.disabled = false;
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.className = 'trade-submit-btn buy';
                        submitBtn.innerHTML = '<i class="fa-solid fa-cart-shopping"></i> 确认买入';
                    }
                } else {
                    // 卖出模式：严格判断是否有持仓
                    if (data.available_shares <= 0) {
                        if (availableBadge) {
                            availableBadge.innerHTML = `<span style="color: #ef4444; font-weight: 700;"><i class="fa-solid fa-triangle-exclamation"></i> 当前可用持仓为 0 股 (T+1锁定中或未持仓)</span>`;
                        }
                        if (sharesInput) {
                            sharesInput.value = 0;
                            sharesInput.disabled = true;
                        }
                        document.querySelectorAll('.fraction-btn').forEach(btn => btn.disabled = true);
                        if (submitBtn) {
                            submitBtn.disabled = true;
                            submitBtn.className = 'trade-submit-btn disabled';
                            submitBtn.innerHTML = '<i class="fa-solid fa-ban"></i> 当前无可用持仓不可卖出';
                        }
                    } else {
                        if (availableBadge) {
                            availableBadge.innerHTML = `持仓可用: <strong style="color:#10b981;">${data.available_shares} 股</strong> (最多可卖: ${data.max_shares}股 / ${lots}手)`;
                        }
                        if (sharesInput) {
                            sharesInput.disabled = false;
                            if (parseInt(sharesInput.value) > data.available_shares || parseInt(sharesInput.value) <= 0) {
                                sharesInput.value = data.available_shares;
                            }
                        }
                        document.querySelectorAll('.fraction-btn').forEach(btn => btn.disabled = false);
                        if (submitBtn) {
                            submitBtn.disabled = false;
                            submitBtn.className = 'trade-submit-btn sell';
                            submitBtn.innerHTML = '<i class="fa-solid fa-arrow-right-from-bracket"></i> 确认卖出';
                        }
                    }
                }

                onTradeInputChange();
            }
        } catch (e) {
            console.error("Update trade limits error", e);
        }
    }

    function applyTradeCalculationToUI(data) {
        state.activeTrade.shares = data.target_shares;
        const amount = data.trade_amount || 0;
        const fee = data.total_fee || 0;
        const total = (state.activeTrade.side === 'BUY') ? (data.total_cost || 0) : (data.net_receive || 0);

        document.getElementById('trade-estimate-amount').innerText = `¥${amount.toLocaleString(undefined, {minimumFractionDigits: 2})}`;
        document.getElementById('trade-estimate-fee').innerText = `¥${fee.toFixed(2)} (佣金¥${data.commission}${data.stamp_duty > 0 ? '+印花税¥'+data.stamp_duty : ''})`;
        document.getElementById('trade-estimate-total').innerText = `¥${total.toLocaleString(undefined, {minimumFractionDigits: 2})}`;
    }

    async function submitTrade() {
        const symbol = state.activeTrade.symbol;
        const name = state.activeTrade.name;
        const price = Number(document.getElementById('trade-input-price').value);
        const shares = parseInt(document.getElementById('trade-input-shares').value);
        const side = state.activeTrade.side;

        if (side === 'SELL' && state.activeTrade.availableShares <= 0) {
            showToast("当前未持有该股票，无法卖出！", "error");
            return;
        }

        if (price <= 0) {
            showToast("请输入合法的委托价格！", "error");
            return;
        }
        if (shares <= 0) {
            showToast("请输入合法的委托股数！", "error");
            return;
        }
        if (side === 'BUY' && shares % 100 !== 0) {
            showToast("A 股买入数量必须为 100 股（1手）的整数倍！", "error");
            return;
        }

        const endpoint = (side === 'BUY') ? '/api/paper/trade/buy' : '/api/paper/trade/sell';
        const payload = (side === 'BUY') 
            ? { symbol, name, price, shares }
            : { symbol, price, shares };

        try {
            const btn = document.getElementById('trade-submit-btn');
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 撮合交易中...';

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            btn.disabled = false;

            if (res.ok) {
                showToast(data.message || "交易执行成功！", "success");
                closeTradeModal();
                // 1. 彻底刷新全盘资产数据与持仓表格
                await loadPaperTradingOverview();
                // 2. 清除成交流水缓存与图表缓存，联动刷新 Canvas 买卖点
                if (window.thsChartMemoryCache) {
                    window.thsChartMemoryCache.delete(`tx_${symbol}`);
                    window.thsChartMemoryCache.delete(`${symbol}_minute`);
                    window.thsChartMemoryCache.delete(`${symbol}_daily`);
                }
                // 3. 若当前正打开该股票走势图/买卖点面板，即刻刷新买卖点 B/S 标记
                if (typeof window.loadAndRenderThsChart === 'function' && window.activeThsStock && window.activeThsStock.symbol === symbol) {
                    window.loadAndRenderThsChart(symbol, window.activeThsPeriod || 'minute', false);
                }
                // 4. 若当前正在右侧买卖点看板，即刻联动重绘
                if (typeof window.renderThsStockTradesDashboard === 'function' && window.activeThsStock && window.activeThsStock.symbol === symbol) {
                    window.renderThsStockTradesDashboard();
                }
                // 5. 触发全局联动自定义事件
                window.dispatchEvent(new CustomEvent('paper-trade-executed', {
                    detail: { symbol, name, side, price, shares }
                }));
            } else {
                showToast(data.detail || JSON.stringify(data), "error");
                if (side === 'BUY') {
                    btn.innerHTML = '<i class="fa-solid fa-cart-shopping"></i> 确认买入';
                } else {
                    btn.innerHTML = '<i class="fa-solid fa-arrow-right-from-bracket"></i> 确认卖出';
                }
            }
        } catch (e) {
            showToast("网络请求异常: " + e, "error");
        }
    }

    // ----------------------------------------------------------------------
    // 2. 初始本金设置与重置 (Initial Capital & Reset)
    // ----------------------------------------------------------------------

    function openCapitalModal() {
        const modal = document.getElementById('paper-capital-modal');
        if (modal) {
            modal.style.display = 'flex';
        }
        const curInitial = state.accountOverview ? state.accountOverview.initial_capital : 1000000;
        const input = document.getElementById('paper-capital-input');
        if (input) {
            input.value = curInitial;
        }
        highlightActivePreset(curInitial);
    }

    function closeCapitalModal() {
        const modal = document.getElementById('paper-capital-modal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    function setCapitalPreset(amount, btnElement) {
        const input = document.getElementById('paper-capital-input');
        if (input) {
            input.value = amount;
        }
        highlightActivePreset(amount, btnElement);
    }

    function highlightActivePreset(amount, btnElement) {
        document.querySelectorAll('.capital-preset-btn').forEach(btn => btn.classList.remove('active'));
        if (btnElement) {
            btnElement.classList.add('active');
        } else {
            document.querySelectorAll('.capital-preset-btn').forEach(btn => {
                if (btn.dataset.amount == amount) {
                    btn.classList.add('active');
                }
            });
        }
    }

    async function submitCapitalInit() {
        const capital = Number(document.getElementById('paper-capital-input').value);
        const resetPositions = document.getElementById('paper-capital-reset-check').checked;

        if (capital <= 0) {
            showToast("初始本金必须大于 0！", "error");
            return;
        }

        try {
            const res = await fetch('/api/paper/account/init', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    initial_capital: capital,
                    reset_positions: resetPositions
                })
            });
            const data = await res.json();
            if (res.ok) {
                showToast(`本金已成功设置为 ¥${capital.toLocaleString()}${resetPositions ? '（已重置清空持仓与所有历史成交）' : ''}`, "success");
                closeCapitalModal();
                await loadPaperTradingOverview();
                await loadTransactions();
                if (typeof activeStockTransactions !== 'undefined') {
                    activeStockTransactions = [];
                    const btnTrades = document.getElementById('btn-tab-trades');
                    if (btnTrades) btnTrades.innerHTML = '🎯 买卖点复盘 (0)';
                    if (typeof renderThsStockTradesDashboard === 'function') {
                        renderThsStockTradesDashboard();
                    }
                }
            } else {
                showToast("设置失败: " + (data.detail || JSON.stringify(data)), "error");
            }
        } catch (e) {
            showToast("请求异常: " + e, "error");
        }
    }

    // ----------------------------------------------------------------------
    // 3. 模拟盘全景数据拉取与表格渲染 (动态重算)
    // ----------------------------------------------------------------------

    async function loadPaperTradingOverview() {
        try {
            const res = await fetch('/api/paper/account');
            if (res.ok) {
                const data = await res.json();
                state.accountOverview = data;

                const totAssets = data.total_assets !== undefined ? data.total_assets : (data.total_asset || 0);
                const availCash = data.available_cash !== undefined ? data.available_cash : (data.cash || 0);
                const mktVal = data.total_market_value !== undefined ? data.total_market_value : (data.market_value || 0);
                const retAmt = data.total_return_amount !== undefined ? data.total_return_amount : (data.total_profit || 0);
                const retPct = data.total_return_pct !== undefined ? data.total_return_pct : (data.total_profit_pct || 0);

                // 1. 顶部资产卡片重算呈现
                if (document.getElementById('shadow-total-assets')) {
                    document.getElementById('shadow-total-assets').innerText = `¥${Number(totAssets).toLocaleString(undefined, {minimumFractionDigits: 2})}`;
                }
                if (document.getElementById('shadow-free-cash')) {
                    document.getElementById('shadow-free-cash').innerText = `¥${Number(availCash).toLocaleString(undefined, {minimumFractionDigits: 2})}`;
                }
                if (document.getElementById('shadow-market-val')) {
                    document.getElementById('shadow-market-val').innerText = `¥${Number(mktVal).toLocaleString(undefined, {minimumFractionDigits: 2})}`;
                }
                if (document.getElementById('shadow-total-pnl')) {
                    const sign = retAmt >= 0 ? '+' : '';
                    const color = retAmt >= 0 ? 'text-red' : 'text-green';
                    document.getElementById('shadow-total-pnl').innerHTML = `<span class="${color}">${sign}¥${Number(retAmt).toLocaleString(undefined, {minimumFractionDigits: 2})} (${sign}${retPct}%)</span>`;
                }

                // 2. 渲染持仓列表
                renderPositionsTable(data.positions || []);

                // 3. 同步拉取成交流水
                if (state.currentTab === 'transactions') {
                    loadTransactions();
                }
            }
        } catch (e) {
            console.error("Load paper trading overview error", e);
        }
    }

    function renderPositionsTable(positions) {
        const tbody = document.getElementById('shadow-positions-tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!positions || positions.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-muted, #64748b); padding: 40px;"><i class="fa-solid fa-box-open" style="font-size: 24px; margin-bottom: 8px; display: block;"></i>暂无持仓股票。在分时K线中点击【模拟买入】快速建仓。</td></tr>';
            return;
        }

        positions.forEach(pos => {
            const tr = document.createElement('tr');
            const pnlAmt = pos.profit_amount !== undefined ? pos.profit_amount : (pos.pnl_amount || 0);
            const pnlPct = pos.profit_pct !== undefined ? pos.profit_pct : (pos.pnl_pct || 0);
            const sign = pnlAmt >= 0 ? '+' : '';
            const color = pnlAmt >= 0 ? 'text-red' : 'text-green';
            const isT0 = pos.is_t0 || pos.settlement === 'T+0';
            const settleBadge = isT0 
                ? '<span class="badge" style="background: rgba(6,182,212,0.15); color: #06b6d4; border: 1px solid rgba(6,182,212,0.3); font-size: 10px; margin-left: 4px;">T+0</span>'
                : '<span class="badge" style="background: rgba(245,158,11,0.15); color: #f59e0b; border: 1px solid rgba(245,158,11,0.3); font-size: 10px; margin-left: 4px;">T+1</span>';

            const availShares = pos.available_shares !== undefined ? pos.available_shares : (isT0 ? pos.shares : 0);
            const todayBuy = pos.today_buy_shares || (pos.shares - availShares);
            const availText = isT0 
                ? `<span style="font-size:11px; color:#06b6d4;">(随时可卖)</span>` 
                : `<span style="font-size:11px; color:${availShares > 0 ? '#10b981' : '#f59e0b'};">(可用 ${availShares}股${todayBuy > 0 ? ' · 冻结'+todayBuy+'股' : ''})</span>`;

            tr.innerHTML = `
                <td>
                    <strong style="font-size: 14px;">${pos.name}</strong> 
                    <span style="color: #0284c7; font-size: 11px; font-family: 'JetBrains Mono', monospace; background: rgba(2,132,199,0.1); padding: 1px 5px; border-radius: 4px;">${pos.symbol}</span>
                    ${settleBadge}
                </td>
                <td style="font-family: 'JetBrains Mono', monospace; font-weight: 600;">
                    ${pos.shares.toLocaleString()} 股 ${availText}
                </td>
                <td style="font-family: 'JetBrains Mono', monospace;">¥${Number(pos.cost_price).toFixed(2)}</td>
                <td style="font-family: 'JetBrains Mono', monospace; font-weight: 700;">¥${Number(pos.current_price).toFixed(2)}</td>
                <td style="font-family: 'JetBrains Mono', monospace; font-weight: 700;">¥${Number(pos.market_value).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                <td class="${color}" style="font-family: 'JetBrains Mono', monospace; font-weight: 700;">
                    ${sign}¥${Number(pnlAmt).toLocaleString(undefined, {minimumFractionDigits: 2})} (${sign}${pnlPct}%)
                </td>
                <td style="white-space: nowrap;">
                    <button class="btn btn-sm btn-outline" style="padding: 4px 8px; font-size: 12px; color: #eb3323; border-color: rgba(235,51,35,0.4);" onclick="PaperTrading.openTradeModal('${pos.symbol}', '${pos.name}', 'BUY', ${pos.current_price})">
                        <i class="fa-solid fa-plus"></i> 加仓
                    </button>
                    <button class="btn btn-sm btn-outline" style="padding: 4px 8px; font-size: 12px; color: #059669; border-color: rgba(5,150,105,0.4); margin-left: 4px;" onclick="PaperTrading.openTradeModal('${pos.symbol}', '${pos.name}', 'SELL', ${pos.current_price})">
                        <i class="fa-solid fa-minus"></i> 平仓
                    </button>
                    <button class="btn btn-sm btn-outline" style="padding: 4px 8px; font-size: 12px; color: #0284c7; border-color: rgba(2,132,199,0.4); margin-left: 4px;" onclick="openTonghuashunModal('${pos.symbol}', '${pos.name}', 'minute').then(() => switchRightPanel('trades'))">
                        <i class="fa-solid fa-bullseye"></i> 买卖点
                    </button>
                    <button class="btn btn-sm btn-outline" style="padding: 4px 8px; font-size: 12px; margin-left: 4px;" onclick="viewInQuantTerminal('${pos.symbol}', '${pos.name}')">
                        <i class="fa-solid fa-chart-line"></i> 诊断
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    async function loadTransactions() {
        const tbody = document.getElementById('shadow-transactions-tbody');
        if (!tbody) return;

        try {
            const res = await fetch('/api/paper/transactions');
            if (res.ok) {
                const txs = await res.json();
                tbody.innerHTML = '';

                if (!txs || txs.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-muted, #64748b); padding: 40px;"><i class="fa-solid fa-receipt" style="font-size: 24px; margin-bottom: 8px; display: block;"></i>暂无历史成交流水记录。</td></tr>';
                    return;
                }

                txs.forEach(tx => {
                    const tr = document.createElement('tr');
                    const isBuy = tx.side === 'BUY';
                    const sideBadge = isBuy 
                        ? '<span class="badge" style="background: rgba(235,51,35,0.12); color: #eb3323; border: 1px solid rgba(235,51,35,0.35); padding: 2px 8px; border-radius: 4px; font-weight: 700;">买入</span>'
                        : '<span class="badge" style="background: rgba(5,150,105,0.12); color: #059669; border: 1px solid rgba(5,150,105,0.35); padding: 2px 8px; border-radius: 4px; font-weight: 700;">卖出</span>';

                    const pnlText = (!isBuy && tx.realized_pnl !== undefined)
                        ? `<span class="${tx.realized_pnl >= 0 ? 'text-red' : 'text-green'} font-mono" style="font-weight: 700;">${tx.realized_pnl >= 0 ? '+' : ''}¥${tx.realized_pnl}</span>`
                        : '<span style="color: #94a3b8;">--</span>';

                    tr.innerHTML = `
                        <td style="font-size: 12px; color: var(--text-muted, #64748b); font-family: 'JetBrains Mono', monospace;">${tx.created_at || '--'}</td>
                        <td><strong>${tx.name}</strong> <span style="color: #0284c7; font-size: 11px; font-family: 'JetBrains Mono', monospace;">(${tx.symbol})</span></td>
                        <td>${sideBadge}</td>
                        <td style="font-family: 'JetBrains Mono', monospace;">¥${Number(tx.price).toFixed(2)}</td>
                        <td style="font-family: 'JetBrains Mono', monospace; font-weight: 600;">${tx.shares.toLocaleString()} 股</td>
                        <td style="font-family: 'JetBrains Mono', monospace;">¥${Number(tx.amount).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                        <td>${pnlText}</td>
                    `;
                    tbody.appendChild(tr);
                });
            }
        } catch (e) {
            console.error("Load transactions error", e);
        }
    }

    function switchPortfolioTab(tab) {
        state.currentTab = tab;
        const btnPos = document.getElementById('btn-paper-tab-positions');
        const btnTx = document.getElementById('btn-paper-tab-tx');
        const viewPos = document.getElementById('paper-positions-view');
        const viewTx = document.getElementById('paper-transactions-view');

        if (tab === 'positions') {
            if (btnPos) btnPos.classList.add('active');
            if (btnTx) btnTx.classList.remove('active');
            if (viewPos) viewPos.style.display = 'block';
            if (viewTx) viewTx.style.display = 'none';
        } else {
            if (btnTx) btnTx.classList.add('active');
            if (btnPos) btnPos.classList.remove('active');
            if (viewPos) viewPos.style.display = 'none';
            if (viewTx) viewTx.style.display = 'block';
            loadTransactions();
        }
    }

    // 全局快捷键与遮罩层点击退出监听
    document.addEventListener('DOMContentLoaded', () => {
        const tradeModal = document.getElementById('paper-trade-modal');
        if (tradeModal) {
            tradeModal.addEventListener('click', (e) => {
                if (e.target === tradeModal) closeTradeModal();
            });
        }
        const capModal = document.getElementById('paper-capital-modal');
        if (capModal) {
            capModal.addEventListener('click', (e) => {
                if (e.target === capModal) closeCapitalModal();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeTradeModal();
                closeCapitalModal();
            }
        });

        loadPaperTradingOverview();
    });

    return {
        openTradeModal,
        closeTradeModal,
        switchTradeSide,
        setTradeFraction,
        addSharesStep,
        onTradeInputChange,
        submitTrade,
        openCapitalModal,
        closeCapitalModal,
        setCapitalPreset,
        submitCapitalInit,
        loadPaperTradingOverview,
        switchPortfolioTab,
        showToast
    };
})();
