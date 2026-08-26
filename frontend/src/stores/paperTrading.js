import { defineStore } from 'pinia';
import { getPaperAccount, executePaperOrder, resetPaperAccount, getPaperTransactions } from '@/api/paper';
import { useQuoteStore } from './quoteBus';

export const usePaperStore = defineStore('paperTrading', {
  state: () => ({
    isOpen: false,            // 模拟盘总览弹窗开关
    orderModalOpen: false,    // 下单弹窗开关
    orderParams: {
      symbol: '',
      name: '',
      action: 'BUY',          // 'BUY' | 'SELL'
      price: 0,
      shares: 100
    },
    account: {
      initial_cash: 1000000.0,
      available_cash: 1000000.0,
      total_asset: 1000000.0,
      market_value: 0.0,
      total_profit: 0.0,
      total_profit_pct: 0.0,
      positions: {}
    },
    transactions: [],
    loading: false
  }),

  actions: {
    async fetchAccount() {
      try {
        const data = await getPaperAccount();
        if (data) {
          this.account = data;
          // 将所有持仓股票注册到 QuoteBus 以便实时刷新市值
          const quoteStore = useQuoteStore();
          if (data.positions) {
            Object.keys(data.positions).forEach(sym => quoteStore.registerSymbol(sym));
          }
        }
      } catch (e) {
        console.error('Fetch paper account failed:', e);
      }
    },

    async fetchTransactions(symbol = '') {
      try {
        const list = await getPaperTransactions(symbol);
        if (Array.isArray(list)) {
          this.transactions = list;
        }
      } catch (e) {}
    },

    openTradeModal(symbol, name, action = 'BUY', currentPrice = 0) {
      this.orderParams = {
        symbol,
        name: name || symbol,
        action,
        price: Number(currentPrice) || 10.0,
        shares: 100
      };
      this.orderModalOpen = true;
    },

    closeTradeModal() {
      this.orderModalOpen = false;
    },

    async submitOrder() {
      this.loading = true;
      try {
        const res = await executePaperOrder({
          symbol: this.orderParams.symbol,
          name: this.orderParams.name,
          action: this.orderParams.action,
          price: Number(this.orderParams.price),
          shares: parseInt(this.orderParams.shares, 10)
        });
        await this.fetchAccount();
        this.closeTradeModal();
        return res;
      } finally {
        this.loading = false;
      }
    },

    async resetAccount(cash = 1000000) {
      await resetPaperAccount(cash);
      await this.fetchAccount();
    }
  }
});
