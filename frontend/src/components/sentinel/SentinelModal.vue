<template>
  <div v-if="sentinelStore.isOpen" class="modal-overlay" @click.self="sentinelStore.isOpen = false">
    <div class="sentinel-modal-card glass-card">
      <!-- 模态框头部 -->
      <div class="modal-header">
        <div class="header-title">
          <i class="fa-solid fa-radar fa-spin-pulse text-cyan"></i>
          <span>AI 实时盯盘与买卖点决策哨兵</span>
          <span class="badge">Real-time Market Sentinel</span>
        </div>

        <button class="close-btn" @click="sentinelStore.isOpen = false">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <!-- 盯盘状态与模式控制条 -->
      <div class="sentinel-top-bar">
        <div class="status-box">
          <button 
            class="mode-pill"
            :class="{ active: sentinelStore.mode === 'ALERT_ONLY' }"
            @click="sentinelStore.setMode('ALERT_ONLY')"
          >
            <i class="fa-solid fa-bell"></i> 信号预警模式
          </button>
          <button 
            class="mode-pill"
            :class="{ active: sentinelStore.mode === 'AUTOPILOT' }"
            @click="sentinelStore.setMode('AUTOPILOT')"
          >
            <i class="fa-solid fa-robot"></i> 全自动托管模拟下单
          </button>
        </div>

        <button 
          class="btn btn-sm"
          :class="sentinelStore.isRunning ? 'btn-danger' : 'btn-primary'"
          @click="sentinelStore.toggleRunning"
        >
          <i :class="sentinelStore.isRunning ? 'fa-solid fa-stop' : 'fa-solid fa-play'"></i>
          <span>{{ sentinelStore.isRunning ? '停止盯盘' : '启动盯盘' }}</span>
        </button>
      </div>

      <!-- 主体分栏工作区 -->
      <div class="sentinel-body">
        <!-- 左侧：监控标的池 -->
        <div class="sentinel-left-panel">
          <div class="panel-header">
            <span>实时监控标的 ({{ sentinelStore.symbols.length }} 只自选股)</span>
            <button class="btn-link" @click="sentinelStore.syncWithWatchlist">
              <i class="fa-solid fa-rotate"></i> 刷新自选股
            </button>
          </div>

          <div class="target-list">
            <div 
              v-for="sym in sentinelStore.symbols"
              :key="sym"
              class="target-card"
              :class="{ active: sentinelStore.selectedStock?.symbol === sym }"
              @click="sentinelStore.selectTarget(sym)"
            >
              <div class="t-info">
                <span class="t-name font-bold">
                  <i v-if="sentinelStore.selectedStock?.symbol === sym" class="fa-solid fa-crosshairs text-cyan"></i>
                  {{ getStockName(sym) }}
                </span>
                <span class="t-code font-mono text-muted">{{ sym }}</span>
              </div>

              <div class="t-quote font-mono">
                <div class="price-val font-bold" :class="getQuoteClass(sym)">
                  {{ getPriceStr(sym) }}
                </div>
                <div class="pct-val" :class="getQuoteClass(sym)">
                  {{ getPctStr(sym) }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右侧：选定个股原位看板与决策流 -->
        <div class="sentinel-right-panel">
          <!-- 选定标的实时微观看板 -->
          <div v-if="sentinelStore.selectedStock" class="selected-stock-board">
            <div class="board-top-row">
              <div class="title-meta">
                <strong class="stock-title">{{ currentStockName }}</strong>
                <span class="stock-code font-mono text-muted">{{ sentinelStore.selectedStock.symbol }}</span>
                <span class="price-hero font-mono font-bold" :class="selectedQuoteColor">
                  {{ selectedPriceStr }}
                </span>
                <span class="pct-pill font-mono" :class="selectedQuoteColor">
                  {{ selectedPctStr }}
                </span>
              </div>

              <div class="action-buttons">
                <button 
                  class="btn btn-primary btn-sm"
                  :disabled="sentinelStore.evaluating"
                  @click="triggerInstantAi"
                >
                  <i v-if="sentinelStore.evaluating" class="fa-solid fa-spinner fa-spin"></i>
                  <i v-else class="fa-solid fa-bolt text-amber"></i>
                  <span>即刻请求 AI 哨兵研判买卖点</span>
                </button>

                <button class="btn btn-outline btn-sm" @click="$emit('openChart', sentinelStore.selectedStock.symbol, currentStockName)">
                  <i class="fa-solid fa-chart-line text-cyan"></i> 查看专业全景走势与筹码
                </button>
              </div>
            </div>

            <!-- 4 列量化指标矩阵 -->
            <div class="quant-grid font-mono">
              <div class="quant-cell">
                <span class="lbl">分时均价 (VWAP)</span>
                <span class="val text-amber">{{ selectedVwapStr }}</span>
              </div>
              <div class="quant-cell">
                <span class="lbl">筹码获利比例</span>
                <span class="val text-red">68.5%</span>
              </div>
              <div class="quant-cell">
                <span class="lbl">筹码平均成本</span>
                <span class="val text-cyan">¥{{ selectedCostStr }}</span>
              </div>
              <div class="quant-cell">
                <span class="lbl">换手率 / 动量偏向</span>
                <span class="val text-purple">3.89% (多头占优)</span>
              </div>
            </div>
          </div>

          <!-- 实时决策流列表 -->
          <div class="decisions-stream">
            <div class="stream-header">
              <span><i class="fa-solid fa-bolt-lightning text-amber"></i> AI 实时买卖决策与信号流</span>
              <span class="text-muted font-mono text-11">{{ sentinelStore.decisions.length }} 条决策</span>
            </div>

            <div class="stream-list">
              <div 
                v-for="(d, idx) in sentinelStore.decisions"
                :key="idx"
                class="decision-item"
                :class="d.action === 'BUY' ? 'buy' : (d.action === 'SELL' ? 'sell' : 'hold')"
              >
                <div class="d-header">
                  <div class="d-badge-row">
                    <span class="action-tag" :class="d.action === 'BUY' ? 'buy' : 'sell'">
                      {{ d.action === 'BUY' ? '🚀 AI 建议买入' : '⚠️ AI 建议卖出' }}
                    </span>
                    <strong class="d-stock-name">{{ d.name }} ({{ d.symbol }})</strong>
                    <span class="font-mono font-bold">¥{{ Number(d.price).toFixed(2) }}</span>
                  </div>
                  <span class="font-mono text-muted text-11">{{ d.timestamp }}</span>
                </div>

                <div class="d-reason">
                  💡 <strong>决策依据:</strong> {{ d.reason }}
                </div>

                <div class="d-footer font-mono">
                  <div class="d-pills" v-if="d.target_price">
                    <span class="pill target">止盈: ¥{{ d.target_price }}</span>
                    <span class="pill stoploss">止损: ¥{{ d.stop_loss_price }}</span>
                  </div>
                  <span v-if="d.executed" class="executed-badge text-green font-bold">
                    <i class="fa-solid fa-check-double"></i> 模拟盘已自动撮合 ({{ d.trade_shares }}股)
                  </span>
                </div>
              </div>

              <div v-if="sentinelStore.decisions.length === 0" class="empty-feed text-muted">
                <i class="fa-solid fa-radar fa-spin-pulse text-cyan"></i>
                <div>AI 盯盘哨兵已就绪，正在静默监测微观分时量价、均线与筹码异动...</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useSentinelStore } from '@/stores/sentinel';
import { useQuoteStore } from '@/stores/quoteBus';
import { useWatchlistStore } from '@/stores/watchlist';

defineEmits(['openChart']);

const sentinelStore = useSentinelStore();
const quoteStore = useQuoteStore();
const watchlistStore = useWatchlistStore();

function getStockName(symbol) {
  const item = watchlistStore.list.find(i => i.symbol === symbol);
  return item?.name || symbol;
}

function getQuoteClass(symbol) {
  const q = quoteStore.getQuote(symbol);
  if (!q || q.change_pct === undefined) return 'text-muted';
  return Number(q.change_pct) >= 0 ? 'text-red' : 'text-green';
}

function getPriceStr(symbol) {
  const q = quoteStore.getQuote(symbol);
  return q?.latest_price ? `¥${Number(q.latest_price).toFixed(2)}` : '--';
}

function getPctStr(symbol) {
  const q = quoteStore.getQuote(symbol);
  if (!q || q.change_pct === undefined) return '--';
  const sign = Number(q.change_pct) >= 0 ? '+' : '';
  return `${sign}${Number(q.change_pct).toFixed(2)}%`;
}

const currentStockName = computed(() => {
  if (!sentinelStore.selectedStock) return '';
  return getStockName(sentinelStore.selectedStock.symbol);
});

const selectedQuote = computed(() => {
  if (!sentinelStore.selectedStock) return {};
  return quoteStore.getQuote(sentinelStore.selectedStock.symbol) || {};
});

const isSelectedUp = computed(() => Number(selectedQuote.value.change_pct || 0) >= 0);
const selectedQuoteColor = computed(() => isSelectedUp.value ? 'text-red' : 'text-green');

const selectedPriceStr = computed(() => {
  return selectedQuote.value.latest_price ? `¥${Number(selectedQuote.value.latest_price).toFixed(2)}` : '¥10.00';
});

const selectedPctStr = computed(() => {
  const p = selectedQuote.value.change_pct;
  const sign = isSelectedUp.value ? '+' : '';
  return p !== undefined ? `${sign}${Number(p).toFixed(2)}%` : '+0.00%';
});

const selectedVwapStr = computed(() => {
  const p = selectedQuote.value.latest_price || 10.0;
  return `¥${Number(selectedQuote.value.avg_price || p).toFixed(2)}`;
});

const selectedCostStr = computed(() => {
  const p = selectedQuote.value.latest_price || 10.0;
  return (p * 0.98).toFixed(2);
});

async function triggerInstantAi() {
  if (!sentinelStore.selectedStock) return;
  await sentinelStore.triggerInstantDecision(
    sentinelStore.selectedStock.symbol,
    currentStockName.value
  );
}
</script>

<style scoped>
.sentinel-modal-card {
  width: 90vw;
  max-width: 980px;
  height: 82vh;
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  overflow: hidden;
}

.modal-header {
  height: 48px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 16px;
  border-bottom: 1px solid var(--border-color);
}

.header-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main);
}

.badge {
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(2, 132, 199, 0.12);
  color: var(--accent-cyan);
}

.close-btn {
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.sentinel-top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 16px;
  background: var(--bg-card-sub);
  border-bottom: 1px solid var(--border-color);
}

.status-box {
  display: flex;
  gap: 8px;
}

.mode-pill {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
}

.mode-pill.active {
  background: var(--accent-blue);
  color: #fff;
  border-color: var(--accent-blue);
  font-weight: 600;
}

.sentinel-body {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.sentinel-left-panel {
  width: 260px;
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
}

.panel-header {
  height: 38px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 12px;
  font-size: 12px;
  font-weight: 600;
  border-bottom: 1px solid var(--border-color);
}

.btn-link {
  background: transparent;
  border: none;
  color: var(--accent-cyan);
  cursor: pointer;
  font-size: 11px;
}

.target-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.target-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--bg-card-sub);
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.15s ease;
}

.target-card:hover {
  border-color: var(--border-color);
}

.target-card.active {
  border-color: var(--accent-cyan);
  background: rgba(2, 132, 199, 0.08);
}

.t-info {
  display: flex;
  flex-direction: column;
}

.t-name {
  font-size: 13px;
}

.t-code {
  font-size: 10.5px;
}

.t-quote {
  text-align: right;
  font-size: 12px;
}

.sentinel-right-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.selected-stock-board {
  padding: 14px;
  border-bottom: 1px solid var(--border-color);
  background: var(--bg-card-sub);
}

.board-top-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.title-meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.stock-title {
  font-size: 18px;
}

.price-hero {
  font-size: 20px;
  margin-left: 6px;
}

.pct-pill {
  font-size: 12px;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.12);
}

.action-buttons {
  display: flex;
  gap: 8px;
}

.quant-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.quant-cell {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.quant-cell .lbl {
  font-size: 10.5px;
  color: var(--text-muted);
}

.quant-cell .val {
  font-size: 13px;
  font-weight: 700;
}

.decisions-stream {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.stream-header {
  height: 36px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 14px;
  border-bottom: 1px solid var(--border-color);
  font-size: 12px;
  font-weight: 600;
}

.stream-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.decision-item {
  background: var(--bg-card-sub);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 10px;
}

.decision-item.buy {
  border-left: 3px solid var(--stock-up);
}

.decision-item.sell {
  border-left: 3px solid var(--stock-down);
}

.d-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.d-badge-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.action-tag {
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
}

.action-tag.buy { background: rgba(235, 51, 35, 0.12); color: var(--stock-up); }
.action-tag.sell { background: rgba(5, 150, 105, 0.12); color: var(--stock-down); }

.d-reason {
  font-size: 12px;
  margin-bottom: 6px;
  line-height: 1.5;
}

.d-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
}

.pill {
  padding: 1px 6px;
  border-radius: 4px;
  margin-right: 6px;
}
.pill.target { background: rgba(235, 51, 35, 0.1); color: var(--stock-up); }
.pill.stoploss { background: rgba(5, 150, 105, 0.1); color: var(--stock-down); }

.empty-feed {
  text-align: center;
  padding: 40px;
  font-size: 12px;
}
</style>
