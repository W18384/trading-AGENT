import { defineStore } from 'pinia';
import { useQuoteStore } from './quoteBus';

const DEFAULT_WATCHLIST = [
  { symbol: '002582', name: '好想你', desc: '食品饮料 / 休闲零食 / 业绩改善' },
  { symbol: '600519', name: '贵州茅台', desc: '白酒龙头 / 高ROE / 稳健护城河' },
  { symbol: '300750', name: '宁德时代', desc: '动力电池全球第一 / 储能高景气' }
];

export const useWatchlistStore = defineStore('watchlist', {
  state: () => ({
    list: []
  }),

  actions: {
    initWatchlist() {
      try {
        const saved = localStorage.getItem('user_stock_watchlist');
        if (saved) {
          this.list = JSON.parse(saved);
        } else {
          this.list = [...DEFAULT_WATCHLIST];
          this.save();
        }
      } catch (e) {
        this.list = [...DEFAULT_WATCHLIST];
      }

      // 注册至 QuoteBus
      const quoteStore = useQuoteStore();
      this.list.forEach(item => quoteStore.registerSymbol(item.symbol));
    },

    save() {
      try {
        localStorage.setItem('user_stock_watchlist', JSON.stringify(this.list));
      } catch (e) {}
    },

    isInWatchlist(symbol) {
      if (!symbol) return false;
      const clean = String(symbol).trim();
      return this.list.some(item => item.symbol === clean);
    },

    toggleWatchlist(symbol, name = '', desc = '') {
      if (!symbol) return false;
      const clean = String(symbol).trim();
      const idx = this.list.findIndex(item => item.symbol === clean);
      const quoteStore = useQuoteStore();

      if (idx >= 0) {
        this.list.splice(idx, 1);
        this.save();
        return false;
      } else {
        this.list.push({
          symbol: clean,
          name: name || clean,
          desc: desc || `${clean} · 用户自选关注`
        });
        this.save();
        quoteStore.registerSymbol(clean);
        return true;
      }
    },

    addSymbol(symbol, name = '', desc = '') {
      if (!symbol) return;
      const clean = String(symbol).trim();
      if (!this.isInWatchlist(clean)) {
        this.toggleWatchlist(clean, name, desc);
      }
    },

    removeSymbol(symbol) {
      if (!symbol) return;
      const clean = String(symbol).trim();
      if (this.isInWatchlist(clean)) {
        this.toggleWatchlist(clean);
      }
    }
  }
});
