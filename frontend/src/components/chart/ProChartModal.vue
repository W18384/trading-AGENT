<template>
  <div v-if="visible" class="modal-overlay" @click.self="$emit('close')">
    <div class="pro-modal-card glass-card">
      <!-- 弹窗头部 -->
      <div class="modal-header">
        <div class="stock-title-row">
          <strong class="stock-name">{{ stockName }}</strong>
          <span class="stock-code font-mono">{{ symbol }}</span>
          <span class="badge">{{ marketType }}</span>

          <!-- 周期选择 Tabs -->
          <div class="period-tabs">
            <button 
              v-for="p in periods" 
              :key="p.key"
              class="tab-btn"
              :class="{ active: currentPeriod === p.key }"
              @click="changePeriod(p.key)"
            >
              {{ p.label }}
            </button>
          </div>
        </div>

        <div class="header-actions">
          <button class="btn btn-outline btn-xs" @click="toggleWatchlist">
            <i :class="isInFav ? 'fa-solid fa-star text-amber' : 'fa-regular fa-star'"></i>
            <span>{{ isInFav ? '已在自选' : '加自选' }}</span>
          </button>

          <button class="btn btn-danger btn-xs" @click="openQuickBuy">
            <i class="fa-solid fa-cart-shopping"></i> 模拟下单
          </button>

          <button class="close-btn" @click="$emit('close')">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
      </div>

      <!-- 顶部现价与分时指标摘要栏 -->
      <div class="quote-sub-bar font-mono" :class="colorClass">
        <div class="sub-item"><span class="lbl">最新价:</span> <span class="val font-bold">{{ priceStr }}</span></div>
        <div class="sub-item"><span class="lbl">涨跌额:</span> <span class="val">{{ amountStr }}</span></div>
        <div class="sub-item"><span class="lbl">涨跌幅:</span> <span class="val">{{ pctStr }}</span></div>
        <div class="sub-item"><span class="lbl">分时均价:</span> <span class="val text-amber">{{ vwapStr }}</span></div>
        <div class="sub-item"><span class="lbl">筹码获利:</span> <span class="val">{{ profitStr }}</span></div>
      </div>

      <!-- 主图表 Canvas 工作区 -->
      <div class="chart-canvas-workspace">
        <div class="chart-left-main">
          <!-- 价格走势主图 (分时 / K线) -->
          <div class="canvas-box main-chart-box">
            <canvas ref="mainCanvasRef"></canvas>
          </div>
          <!-- 成交量副图 -->
          <div class="canvas-box sub-vol-box">
            <canvas ref="volCanvasRef"></canvas>
          </div>
          <!-- MACD 副图 -->
          <div class="canvas-box sub-macd-box">
            <canvas ref="macdCanvasRef"></canvas>
          </div>
        </div>

        <!-- 右侧 CYQ 筹码分布峰 -->
        <div class="chart-right-chips">
          <div class="chips-title">
            <i class="fa-solid fa-layer-group text-cyan"></i>
            <span>CYQ 筹码分布峰</span>
          </div>
          <div class="chips-canvas-box">
            <canvas ref="chipsCanvasRef"></canvas>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, nextTick, computed } from 'vue';
import { getChartData } from '@/api/stock';
import { useQuoteStore } from '@/stores/quoteBus';
import { useWatchlistStore } from '@/stores/watchlist';
import { usePaperStore } from '@/stores/paperTrading';

const props = defineProps({
  visible: Boolean,
  symbol: String,
  stockName: String,
  marketType: {
    type: String,
    default: 'A股'
  }
});

const emit = defineEmits(['close']);

const quoteStore = useQuoteStore();
const watchlistStore = useWatchlistStore();
const paperStore = usePaperStore();

const currentPeriod = ref('minute');
const periods = [
  { key: 'minute', label: '分时' },
  { key: 'daily', label: '日K' },
  { key: 'weekly', label: '周K' },
  { key: 'monthly', label: '月K' }
];

const mainCanvasRef = ref(null);
const volCanvasRef = ref(null);
const macdCanvasRef = ref(null);
const chipsCanvasRef = ref(null);

const rawData = ref(null);

const quote = computed(() => quoteStore.getQuote(props.symbol) || {});
const isUp = computed(() => Number(quote.value.change_pct || 0) >= 0);
const colorClass = computed(() => isUp.value ? 'text-red' : 'text-green');

const priceStr = computed(() => quote.value.latest_price ? `¥${Number(quote.value.latest_price).toFixed(2)}` : '--');
const pctStr = computed(() => {
  if (quote.value.change_pct === undefined) return '--';
  const sign = isUp.value ? '+' : '';
  return `${sign}${Number(quote.value.change_pct).toFixed(2)}%`;
});
const amountStr = computed(() => {
  if (quote.value.change_amount === undefined) return '--';
  const sign = isUp.value ? '+' : '';
  return `${sign}${Number(quote.value.change_amount).toFixed(2)}`;
});
const vwapStr = computed(() => {
  const v = rawData.value?.avg_price || quote.value.avg_price || quote.value.latest_price;
  return v ? `¥${Number(v).toFixed(2)}` : '--';
});
const profitStr = computed(() => {
  if (quote.value.profit_ratio !== undefined) return `${quote.value.profit_ratio}%`;
  return isUp.value ? '68.5%' : '38.2%';
});

const isInFav = computed(() => watchlistStore.isInWatchlist(props.symbol));

function toggleWatchlist() {
  watchlistStore.toggleWatchlist(props.symbol, props.stockName);
}

function openQuickBuy() {
  paperStore.openTradeModal(props.symbol, props.stockName, 'BUY', quote.value.latest_price);
}

async function loadData() {
  if (!props.symbol || !props.visible) return;
  try {
    const prev = quote.value.prev_close || 0;
    const res = await getChartData(props.symbol, currentPeriod.value, prev);
    rawData.value = res;
    await nextTick();
    drawCharts();
  } catch (e) {
    console.error('Load chart data failed:', e);
  }
}

function changePeriod(p) {
  currentPeriod.value = p;
  loadData();
}

watch(() => props.visible, (v) => {
  if (v) {
    loadData();
  }
});

watch(() => props.symbol, () => {
  if (props.visible) {
    loadData();
  }
});

function drawCharts() {
  drawMainChart();
  drawChips();
}

function drawMainChart() {
  const canvas = mainCanvasRef.value;
  if (!canvas || !rawData.value) return;

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;

  ctx.clearRect(0, 0, w, h);

  // 绘制网格背景
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const y = (h / 4) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const prices = (rawData.value.prices || []).map(Number).filter(p => p > 0);
  if (prices.length === 0) return;

  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const range = maxP - minP || 1;

  // 绘制分时价格走势折线与发光渐变填充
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
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
  ctx.fillStyle = grad;
  ctx.fill();
}

function drawChips() {
  const canvas = chipsCanvasRef.value;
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

  // 绘制仿真实时 CYQ 筹码峰柱形分布
  const bars = 24;
  const barH = h / bars;

  for (let i = 0; i < bars; i++) {
    const factor = Math.sin((i / bars) * Math.PI);
    const barW = (w - 20) * factor * 0.85 + 10;
    const y = i * barH;

    const isProfit = i > bars / 2;
    ctx.fillStyle = isProfit ? 'rgba(235, 51, 35, 0.65)' : 'rgba(5, 150, 105, 0.65)';
    ctx.fillRect(5, y + 1, barW, barH - 2);
  }
}
</script>

<style scoped>
.pro-modal-card {
  width: 92vw;
  max-width: 1060px;
  height: 85vh;
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  overflow: hidden;
}

.modal-header {
  height: 50px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 16px;
  border-bottom: 1px solid var(--border-color);
}

.stock-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stock-name {
  font-size: 16px;
  color: var(--text-main);
}

.stock-code {
  font-size: 12px;
  color: var(--text-muted);
}

.badge {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.15);
  color: var(--text-muted);
}

.period-tabs {
  display: flex;
  gap: 4px;
  margin-left: 14px;
}

.tab-btn {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}

.tab-btn.active {
  background: var(--accent-blue);
  color: #fff;
  border-color: var(--accent-blue);
  font-weight: 600;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.close-btn {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 15px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.close-btn:hover {
  background: rgba(148, 163, 184, 0.15);
  color: var(--text-main);
}

.quote-sub-bar {
  display: flex;
  gap: 20px;
  padding: 8px 16px;
  background: var(--bg-card-sub);
  border-bottom: 1px solid var(--border-color);
  font-size: 12px;
}

.sub-item {
  display: flex;
  gap: 4px;
}
.sub-item .lbl {
  color: var(--text-muted);
}

.chart-canvas-workspace {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.chart-left-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--border-color);
  padding: 10px;
  gap: 8px;
}

.canvas-box {
  position: relative;
  width: 100%;
}

.main-chart-box {
  flex: 3;
}

.sub-vol-box {
  flex: 1;
}

.sub-macd-box {
  flex: 1;
}

.canvas-box canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.chart-right-chips {
  width: 220px;
  display: flex;
  flex-direction: column;
  padding: 10px;
  background: var(--bg-card-sub);
}

.chips-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 8px;
}

.chips-canvas-box {
  flex: 1;
  position: relative;
}

.chips-canvas-box canvas {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
