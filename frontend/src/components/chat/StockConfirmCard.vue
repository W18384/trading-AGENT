<template>
  <div class="stock-confirm-card glass-card" :data-symbol="stock.symbol">
    <!-- 头部信息 -->
    <div class="card-header" @click="$emit('openChart', stock.symbol, stock.name || stock.symbol)">
      <div class="stock-meta">
        <span class="stock-name">{{ stock.name || stock.symbol }}</span>
        <span class="stock-code font-mono">{{ stock.symbol }}</span>
        <span class="badge">{{ stock.market_type || 'A股' }}</span>
        <span class="rating-badge" v-if="stock.alpha_factors">
          <i class="fa-solid fa-chart-candlestick"></i> 评级 {{ stock.alpha_factors.grade || 'A' }} ({{ stock.alpha_factors.composite_score || 80 }}分)
        </span>
      </div>
      <div class="price-meta font-mono">
        <span class="latest-price" :class="colorClass">
          {{ displayPrice }}
        </span>
        <span class="price-chg" :class="colorClass">
          {{ displayPct }} ({{ displayAmount }})
        </span>
      </div>
    </div>

    <!-- 紧凑 12 格金融指标矩阵 -->
    <div class="metrics-grid font-mono">
      <div class="metric-cell"><span class="label">今开</span><span class="value">{{ formatVal(liveStock.open) }}</span></div>
      <div class="metric-cell"><span class="label">最高</span><span class="value text-red">{{ formatVal(liveStock.high) }}</span></div>
      <div class="metric-cell"><span class="label">涨停</span><span class="value text-red">{{ formatVal(limitUp) }}</span></div>
      <div class="metric-cell"><span class="label">换手</span><span class="value">{{ liveStock.turnover_rate || '--' }}</span></div>

      <div class="metric-cell"><span class="label">昨收</span><span class="value">{{ formatVal(liveStock.prev_close) }}</span></div>
      <div class="metric-cell"><span class="label">最低</span><span class="value text-green">{{ formatVal(liveStock.low) }}</span></div>
      <div class="metric-cell"><span class="label">跌停</span><span class="value text-green">{{ formatVal(limitDown) }}</span></div>
      <div class="metric-cell"><span class="label">量(手)</span><span class="value">{{ liveStock.volume || '--' }}</span></div>

      <div class="metric-cell"><span class="label">市盈(TTM)</span><span class="value">{{ liveStock.pe_ttm || '--' }}</span></div>
      <div class="metric-cell"><span class="label">市净率</span><span class="value">{{ liveStock.pb || '--' }}</span></div>
      <div class="metric-cell"><span class="label">总市值</span><span class="value">{{ liveStock.total_mv || '--' }}</span></div>
      <div class="metric-cell"><span class="label">成交额</span><span class="value">{{ liveStock.turnover || '--' }}</span></div>
    </div>

    <!-- 快捷操作栏 -->
    <div class="card-actions">
      <button class="btn btn-primary btn-sm" @click="$emit('openChart', stock.symbol, stock.name || stock.symbol)">
        <i class="fa-solid fa-chart-line"></i> 展开专业走势看板 (分时/K线/筹码)
      </button>

      <div class="sub-actions">
        <button 
          class="btn btn-sm"
          :class="isInFav ? 'btn-warning' : 'btn-outline'"
          @click="watchlistStore.toggleWatchlist(stock.symbol, stock.name, `${stock.symbol} · 自选`)"
        >
          <i :class="isInFav ? 'fa-solid fa-star' : 'fa-regular fa-star'"></i>
          <span>{{ isInFav ? '已在自选' : '加自选' }}</span>
        </button>

        <button class="btn btn-outline btn-sm" @click="openQuickBuy">
          <i class="fa-solid fa-cart-plus text-amber"></i> 模拟买入
        </button>

        <button class="btn btn-outline btn-sm" @click="$emit('startAnalysis', stock.symbol, stock.market_type)">
          <i class="fa-solid fa-bolt text-cyan"></i> 启动 AI 投研
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useQuoteStore } from '@/stores/quoteBus';
import { useWatchlistStore } from '@/stores/watchlist';
import { usePaperStore } from '@/stores/paperTrading';

const props = defineProps({
  stock: {
    type: Object,
    required: true
  }
});

defineEmits(['openChart', 'startAnalysis']);

const quoteStore = useQuoteStore();
const watchlistStore = useWatchlistStore();
const paperStore = usePaperStore();

// 实时响应 QuoteBus 中的数据更新
const liveStock = computed(() => {
  const q = quoteStore.getQuote(props.stock.symbol);
  return { ...props.stock, ...(q || {}) };
});

const isUp = computed(() => Number(liveStock.value.change_pct || 0) >= 0);
const colorClass = computed(() => isUp.value ? 'text-red' : 'text-green');

const displayPrice = computed(() => {
  const p = liveStock.value.latest_price;
  return p !== undefined && p !== null ? `¥${Number(p).toFixed(2)}` : '--';
});

const displayPct = computed(() => {
  const pct = liveStock.value.change_pct;
  const sign = isUp.value ? '+' : '';
  return pct !== undefined && pct !== null ? `${sign}${pct}%` : '--';
});

const displayAmount = computed(() => {
  const amt = liveStock.value.change_amount;
  const sign = isUp.value ? '+' : '';
  return amt !== undefined && amt !== null ? `${sign}${amt}` : '0.00';
});

const limitUp = computed(() => {
  const prev = Number(liveStock.value.prev_close || liveStock.value.latest_price || 10.0);
  return (prev * 1.1).toFixed(2);
});

const limitDown = computed(() => {
  const prev = Number(liveStock.value.prev_close || liveStock.value.latest_price || 10.0);
  return (prev * 0.9).toFixed(2);
});

const isInFav = computed(() => watchlistStore.isInWatchlist(props.stock.symbol));

function formatVal(v) {
  if (v === undefined || v === null || v === '') return '--';
  return typeof v === 'number' ? `¥${v.toFixed(2)}` : (String(v).startsWith('¥') ? v : `¥${v}`);
}

function openQuickBuy() {
  paperStore.openTradeModal(props.stock.symbol, props.stock.name || props.stock.symbol, 'BUY', liveStock.value.latest_price);
}
</script>

<style scoped>
.stock-confirm-card {
  margin-top: 10px;
  padding: 14px;
  border-radius: 10px;
  background: var(--bg-card-sub);
  border: 1px solid var(--border-color);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border-color);
}

.stock-meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.stock-name {
  font-size: 16px;
  font-weight: 700;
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

.rating-badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 4px;
  background: rgba(2, 132, 199, 0.1);
  color: var(--accent-cyan);
  font-weight: 700;
}

.price-meta {
  text-align: right;
}

.latest-price {
  font-size: 18px;
  font-weight: 800;
}

.price-chg {
  font-size: 12px;
  margin-left: 6px;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px 14px;
  padding: 12px 0;
  font-size: 12px;
}

.metric-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.metric-cell .label {
  color: var(--text-muted);
  min-width: 52px;
}

.metric-cell .value {
  color: var(--text-main);
  font-weight: 600;
}

.card-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 10px;
  border-top: 1px solid var(--border-color);
}

.sub-actions {
  display: flex;
  gap: 8px;
}
</style>
