import { defineStore } from 'pinia';
import { getBatchQuotes } from '@/api/stock';

export const useQuoteStore = defineStore('quoteBus', {
  state: () => ({
    quotes: {},          // symbol -> quote data
    activeSymbols: new Set(['002582', '600519', '300750']),
    pollTimer: null,
    pollInterval: 3000,
    isPolling: false
  }),

  getters: {
    getQuote: (state) => (symbol) => {
      if (!symbol) return null;
      return state.quotes[String(symbol).trim()] || null;
    }
  },

  actions: {
    registerSymbol(symbol) {
      if (!symbol) return;
      const clean = String(symbol).trim();
      this.activeSymbols.add(clean);
    },

    registerSymbols(symbols = []) {
      symbols.forEach(s => this.registerSymbol(s));
    },

    updateQuote(symbol, quoteData) {
      if (!symbol || !quoteData) return;
      const clean = String(symbol).trim();
      const existing = this.quotes[clean] || {};
      this.quotes[clean] = { ...existing, ...quoteData };
    },

    async pollAllQuotes() {
      const symList = Array.from(this.activeSymbols).filter(Boolean);
      if (symList.length === 0) return;

      try {
        const list = await getBatchQuotes(symList);
        if (Array.isArray(list)) {
          list.forEach(q => {
            if (q && q.symbol) {
              this.updateQuote(q.symbol, q);
            }
          });
        }
      } catch (err) {
        // silent fail on network glitch
      }
    },

    startPolling(intervalMs = 3000) {
      this.pollInterval = intervalMs;
      if (this.pollTimer) clearInterval(this.pollTimer);
      this.isPolling = true;
      this.pollAllQuotes();
      this.pollTimer = setInterval(() => {
        this.pollAllQuotes();
      }, this.pollInterval);
    },

    stopPolling() {
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
      this.isPolling = false;
    }
  }
});
