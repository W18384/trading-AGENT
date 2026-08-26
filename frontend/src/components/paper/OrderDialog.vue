<template>
  <div v-if="paperStore.orderModalOpen" class="modal-overlay" style="z-index: 1200;" @click.self="paperStore.closeTradeModal">
    <div class="order-card glass-card">
      <div class="modal-header">
        <div class="header-title">
          <i :class="isBuy ? 'fa-solid fa-cart-shopping text-red' : 'fa-solid fa-arrow-right-from-bracket text-green'"></i>
          <span>模拟盘快捷下单 - {{ isBuy ? '买入建仓' : '卖出平仓' }}</span>
        </div>
        <button class="close-btn" @click="paperStore.closeTradeModal">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="order-body font-mono">
        <div class="stock-info-banner">
          <strong>{{ paperStore.orderParams.name }}</strong>
          <span class="text-muted" style="margin-left: 6px;">{{ paperStore.orderParams.symbol }}</span>
        </div>

        <div class="form-row">
          <label class="form-lbl">委托价格 (¥):</label>
          <input 
            v-model.number="paperStore.orderParams.price" 
            type="number" 
            step="0.01" 
            class="form-input"
          />
        </div>

        <div class="form-row">
          <label class="form-lbl">委托股数 (股):</label>
          <input 
            v-model.number="paperStore.orderParams.shares" 
            type="number" 
            step="100" 
            class="form-input"
          />
        </div>

        <!-- 快捷数量选择 (25%, 50%, 100%) -->
        <div class="quick-shares-row" v-if="isBuy">
          <button class="btn btn-outline btn-xs" @click="setSharesRatio(0.25)">25% 仓位</button>
          <button class="btn btn-outline btn-xs" @click="setSharesRatio(0.50)">50% 仓位</button>
          <button class="btn btn-outline btn-xs" @click="setSharesRatio(1.00)">全仓买入</button>
        </div>

        <div class="est-amount-row font-mono">
          <span>预估交易总额:</span>
          <span class="est-val font-bold">¥{{ estTotal }}</span>
        </div>

        <div class="modal-footer">
          <button class="btn btn-outline btn-sm" @click="paperStore.closeTradeModal">取消</button>
          <button 
            class="btn btn-sm"
            :class="isBuy ? 'btn-danger' : 'btn-primary'"
            :disabled="paperStore.loading"
            @click="handleSubmit"
          >
            <i v-if="paperStore.loading" class="fa-solid fa-spinner fa-spin"></i>
            <span>{{ isBuy ? '确认模拟买入' : '确认模拟卖出' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { usePaperStore } from '@/stores/paperTrading';

const paperStore = usePaperStore();

const isBuy = computed(() => paperStore.orderParams.action === 'BUY');

const estTotal = computed(() => {
  const p = Number(paperStore.orderParams.price) || 0;
  const s = Number(paperStore.orderParams.shares) || 0;
  return (p * s).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
});

function setSharesRatio(ratio) {
  const cash = paperStore.account.available_cash || 1000000;
  const price = Number(paperStore.orderParams.price) || 10.0;
  if (price <= 0) return;
  const maxShares = Math.floor((cash * ratio) / price / 100) * 100;
  paperStore.orderParams.shares = Math.max(maxShares, 100);
}

async function handleSubmit() {
  try {
    await paperStore.submitOrder();
    window.alert(`✅ 模拟${isBuy.value ? '买入' : '卖出'}订单已成功自动撮合成交！`);
  } catch (e) {
    window.alert(`⚠️ 下单失败: ${e.message || '资金不足或网络错误'}`);
  }
}
</script>

<style scoped>
.order-card {
  width: 380px;
  border-radius: 10px;
  overflow: hidden;
}

.modal-header {
  height: 44px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 14px;
  border-bottom: 1px solid var(--border-color);
}

.header-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 700;
}

.close-btn {
  background: transparent;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
}

.order-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.stock-info-banner {
  background: var(--bg-card-sub);
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  font-size: 14px;
}

.form-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.form-lbl {
  font-size: 12px;
  color: var(--text-secondary);
}

.form-input {
  width: 140px;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: var(--bg-input);
  color: var(--text-main);
  outline: none;
  font-family: inherit;
  font-size: 13px;
  text-align: right;
}

.quick-shares-row {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.est-amount-row {
  display: flex;
  justify-content: space-between;
  padding-top: 10px;
  border-top: 1px dashed var(--border-color);
  font-size: 12px;
}

.est-val {
  font-size: 14px;
  color: var(--accent-cyan);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 6px;
}
</style>
