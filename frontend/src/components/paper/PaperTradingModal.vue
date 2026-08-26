<template>
  <div v-if="paperStore.isOpen" class="modal-overlay" @click.self="paperStore.isOpen = false">
    <div class="paper-modal-card glass-card">
      <!-- 模态框头部 -->
      <div class="modal-header">
        <div class="header-title">
          <i class="fa-solid fa-wallet text-amber"></i>
          <span>模拟交易与持仓工作台</span>
          <span class="badge">Paper Trading Portfolio</span>
        </div>

        <button class="close-btn" @click="paperStore.isOpen = false">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <!-- 账户核心资产仪表盘 -->
      <div class="account-summary-bar font-mono">
        <div class="summary-card">
          <span class="lbl">总资产 (CNY)</span>
          <span class="val font-bold">¥{{ formatNum(paperStore.account.total_asset) }}</span>
        </div>
        <div class="summary-card">
          <span class="lbl">可用资金</span>
          <span class="val">¥{{ formatNum(paperStore.account.available_cash) }}</span>
        </div>
        <div class="summary-card">
          <span class="lbl">持仓市值</span>
          <span class="val">¥{{ formatNum(paperStore.account.market_value) }}</span>
        </div>
        <div class="summary-card">
          <span class="lbl">累计盈亏</span>
          <span class="val font-bold" :class="totalProfitClass">
            {{ formatProfit(paperStore.account.total_profit) }} ({{ formatPct(paperStore.account.total_profit_pct) }})
          </span>
        </div>
      </div>

      <!-- 持仓列表与流水选项 -->
      <div class="paper-body">
        <div class="table-header">
          <span>当前持仓标的 ({{ positionList.length }} 笔)</span>
          <button class="btn btn-outline btn-xs" @click="handleReset">
            <i class="fa-solid fa-rotate-left"></i> 重置账户 (¥1,000,000)
          </button>
        </div>

        <div class="position-table-box">
          <table class="position-table font-mono">
            <thead>
              <tr>
                <th>标的代码/名称</th>
                <th>持仓股数</th>
                <th>成本均价</th>
                <th>当前市价</th>
                <th>参考市值</th>
                <th>浮动盈亏</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="pos in positionList" :key="pos.symbol">
                <td>
                  <strong>{{ pos.name }}</strong>
                  <span class="text-muted text-11" style="margin-left: 6px;">{{ pos.symbol }}</span>
                </td>
                <td>{{ pos.shares }} 股</td>
                <td>¥{{ Number(pos.cost_price).toFixed(2) }}</td>
                <td>¥{{ Number(pos.current_price).toFixed(2) }}</td>
                <td>¥{{ formatNum(pos.market_value) }}</td>
                <td :class="Number(pos.profit_amount) >= 0 ? 'text-red font-bold' : 'text-green font-bold'">
                  {{ Number(pos.profit_amount) >= 0 ? '+' : '' }}¥{{ Number(pos.profit_amount).toFixed(2) }} ({{ pos.profit_pct }}%)
                </td>
                <td>
                  <button class="btn btn-danger btn-xs" @click="openSell(pos)">
                    平仓卖出
                  </button>
                </td>
              </tr>

              <tr v-if="positionList.length === 0">
                <td colspan="7" class="empty-td text-muted">
                  当前暂无持仓，您可在对话框或盯盘面板点击【模拟买入】快速建仓
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { usePaperStore } from '@/stores/paperTrading';

const paperStore = usePaperStore();

const positionList = computed(() => {
  const p = paperStore.account.positions || {};
  return Object.values(p);
});

const isProfitUp = computed(() => Number(paperStore.account.total_profit || 0) >= 0);
const totalProfitClass = computed(() => isProfitUp.value ? 'text-red' : 'text-green');

function formatNum(v) {
  return Number(v || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatProfit(v) {
  const sign = Number(v || 0) >= 0 ? '+' : '';
  return `${sign}¥${formatNum(v)}`;
}

function formatPct(v) {
  const sign = Number(v || 0) >= 0 ? '+' : '';
  return `${sign}${Number(v || 0).toFixed(2)}%`;
}

function openSell(pos) {
  paperStore.openTradeModal(pos.symbol, pos.name, 'SELL', pos.current_price);
}

async function handleReset() {
  if (window.confirm('确认重置模拟交易账户为 1,000,000 元初始资金吗？所有持仓将清空。')) {
    await paperStore.resetAccount();
  }
}

onMounted(() => {
  paperStore.fetchAccount();
});
</script>

<style scoped>
.paper-modal-card {
  width: 90vw;
  max-width: 960px;
  max-height: 80vh;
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
}

.badge {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(217, 119, 6, 0.12);
  color: var(--accent-amber);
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

.account-summary-bar {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  padding: 14px 16px;
  background: var(--bg-card-sub);
  border-bottom: 1px solid var(--border-color);
}

.summary-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.summary-card .lbl {
  font-size: 11px;
  color: var(--text-muted);
}

.summary-card .val {
  font-size: 15px;
  font-weight: 600;
}

.paper-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px;
}

.table-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
}

.position-table-box {
  border: 1px solid var(--border-color);
  border-radius: 8px;
  overflow: hidden;
}

.position-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  text-align: left;
}

.position-table th, .position-table td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border-color);
}

.position-table th {
  background: var(--bg-card-sub);
  color: var(--text-muted);
  font-weight: 600;
}

.empty-td {
  text-align: center;
  padding: 40px;
}
</style>
