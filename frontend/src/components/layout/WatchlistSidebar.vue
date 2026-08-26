<template>
  <aside class="watchlist-sidebar glass-card">
    <div class="sidebar-header">
      <div class="header-title">
        <i class="fa-solid fa-star text-amber"></i>
        <span>我的自选股</span>
        <span class="count-badge font-mono">({{ watchlistStore.list.length }})</span>
      </div>
      <button class="add-btn" @click="promptAddStock" title="添加自选股">
        <i class="fa-solid fa-plus"></i>
      </button>
    </div>

    <!-- 自选股列表 (带实时 3 秒红绿跳动) -->
    <div class="stock-list-container">
      <div 
        v-for="item in watchlistStore.list" 
        :key="item.symbol"
        class="stock-item"
        @click="$emit('selectStock', item.symbol, item.name)"
      >
        <div class="stock-info">
          <div class="name-row">
            <strong class="stock-name">{{ item.name || item.symbol }}</strong>
            <span class="stock-code font-mono">{{ item.symbol }}</span>
          </div>
          <div class="desc-row text-muted">{{ item.desc }}</div>
        </div>

        <div class="stock-quote font-mono">
          <div class="price-val" :class="getQuoteColorClass(item.symbol)">
            {{ getPriceStr(item.symbol) }}
          </div>
          <div class="pct-val" :class="getQuoteColorClass(item.symbol)">
            {{ getPctStr(item.symbol) }}
          </div>
        </div>

        <button 
          class="remove-btn" 
          @click.stop="watchlistStore.removeSymbol(item.symbol)"
          title="移出自选"
        >
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div v-if="watchlistStore.list.length === 0" class="empty-hint text-muted">
        <i class="fa-regular fa-folder-open"></i>
        <div>暂无自选股</div>
        <div style="font-size: 11px; margin-top: 4px;">点击右上角【+】号快速添加</div>
      </div>
    </div>
  </aside>
</template>

<script setup>
import { useWatchlistStore } from '@/stores/watchlist';
import { useQuoteStore } from '@/stores/quoteBus';

defineEmits(['selectStock']);

const watchlistStore = useWatchlistStore();
const quoteStore = useQuoteStore();

function getQuoteColorClass(symbol) {
  const q = quoteStore.getQuote(symbol);
  if (!q || q.change_pct === undefined) return 'text-muted';
  return Number(q.change_pct) >= 0 ? 'text-red' : 'text-green';
}

function getPriceStr(symbol) {
  const q = quoteStore.getQuote(symbol);
  if (!q || q.latest_price === undefined || q.latest_price === null) return '--';
  return `¥${Number(q.latest_price).toFixed(2)}`;
}

function getPctStr(symbol) {
  const q = quoteStore.getQuote(symbol);
  if (!q || q.change_pct === undefined || q.change_pct === null) return '--';
  const sign = Number(q.change_pct) >= 0 ? '+' : '';
  return `${sign}${Number(q.change_pct).toFixed(2)}%`;
}

function promptAddStock() {
  const sym = window.prompt('请输入要添加自选的股票代码或简称（如 600519、002582 或 宁德时代）：');
  if (sym && sym.trim()) {
    watchlistStore.addSymbol(sym.trim(), sym.trim(), `${sym.trim()} · 用户自选`);
  }
}
</script>

<style scoped>
.watchlist-sidebar {
  width: 280px;
  height: calc(100vh - 56px);
  display: flex;
  flex-direction: column;
  border-radius: 0;
  border-left: none;
  border-top: none;
  border-bottom: none;
}

.sidebar-header {
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px;
  border-bottom: 1px solid var(--border-color);
}

.header-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-main);
}

.count-badge {
  font-size: 11px;
  color: var(--text-muted);
}

.add-btn {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: var(--bg-card-sub);
  color: var(--text-main);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 11px;
  transition: all 0.2s ease;
}

.add-btn:hover {
  background: var(--accent-blue);
  color: #ffffff;
  border-color: var(--accent-blue);
}

.stock-list-container {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stock-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--bg-card-sub);
  border: 1px solid transparent;
  cursor: pointer;
  position: relative;
  transition: all 0.18s ease;
}

.stock-item:hover {
  background: rgba(148, 163, 184, 0.12);
  border-color: var(--border-color);
}

.stock-info {
  flex: 1;
  min-width: 0;
}

.name-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.stock-name {
  font-size: 13.5px;
  color: var(--text-main);
}

.stock-code {
  font-size: 11px;
  color: var(--text-muted);
}

.desc-row {
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}

.stock-quote {
  text-align: right;
  margin-right: 8px;
}

.price-val {
  font-size: 13.5px;
  font-weight: 700;
}

.pct-val {
  font-size: 11px;
  font-weight: 600;
}

.remove-btn {
  width: 20px;
  height: 20px;
  border-radius: 4px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: none;
  align-items: center;
  justify-content: center;
  font-size: 11px;
}

.stock-item:hover .remove-btn {
  display: flex;
}

.remove-btn:hover {
  color: var(--stock-up);
}

.empty-hint {
  text-align: center;
  padding: 40px 10px;
  font-size: 12px;
}

.empty-hint i {
  font-size: 24px;
  margin-bottom: 8px;
}
</style>
