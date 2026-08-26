import { defineStore } from 'pinia';
import { getSentinelStatus, startSentinel, stopSentinel, updateSentinelConfig, quickEvaluateSentinel, subscribeSentinelStream } from '@/api/sentinel';
import { useQuoteStore } from './quoteBus';
import { useWatchlistStore } from './watchlist';

export const useSentinelStore = defineStore('sentinel', {
  state: () => ({
    isOpen: false,
    isRunning: false,
    mode: 'AUTOPILOT',         // 'AUTOPILOT' | 'ALERT_ONLY'
    takeProfit: 3.5,
    stopLoss: 2.0,
    pollInterval: 4,
    symbols: [],
    selectedStock: null,       // { symbol, name }
    decisions: [],
    sseInstance: null,
    evaluating: false
  }),

  actions: {
    async initSentinel() {
      try {
        const data = await getSentinelStatus();
        if (data) {
          this.isRunning = data.is_running;
          this.mode = data.mode || 'AUTOPILOT';
          this.takeProfit = data.take_profit_pct || 3.5;
          this.stopLoss = data.stop_loss_pct || 2.0;
          this.pollInterval = data.poll_interval || 4;
          this.symbols = data.symbols || [];
          this.decisions = data.decisions || [];

          const quoteStore = useQuoteStore();
          this.symbols.forEach(s => quoteStore.registerSymbol(s));

          if (!this.selectedStock && this.symbols.length > 0) {
            this.selectedStock = { symbol: this.symbols[0], name: this.symbols[0] };
          }
        }
      } catch (e) {}

      // 建立后台 SSE 决策监听流
      if (!this.sseInstance) {
        this.sseInstance = subscribeSentinelStream(
          (data) => {
            this.handleSentinelEvent(data);
          },
          (err) => {
            console.warn('Sentinel SSE stream disconnected, will reconnect automatically.');
          }
        );
      }
    },

    syncWithWatchlist() {
      const watchlistStore = useWatchlistStore();
      const syms = watchlistStore.list.map(item => item.symbol).filter(Boolean);
      if (syms.length > 0) {
        this.symbols = [...syms];
        this.saveConfig();
        const quoteStore = useQuoteStore();
        syms.forEach(s => quoteStore.registerSymbol(s));
        if (!this.selectedStock || !syms.includes(this.selectedStock.symbol)) {
          this.selectedStock = { symbol: syms[0], name: syms[0] };
        }
      }
    },

    selectTarget(symbol, name = '') {
      this.selectedStock = { symbol, name: name || symbol };
      const quoteStore = useQuoteStore();
      quoteStore.registerSymbol(symbol);
    },

    async toggleRunning() {
      if (this.isRunning) {
        await stopSentinel();
        this.isRunning = false;
      } else {
        await startSentinel({
          symbols: this.symbols,
          mode: this.mode,
          take_profit_pct: this.takeProfit,
          stop_loss_pct: this.stopLoss,
          poll_interval: this.pollInterval
        });
        this.isRunning = true;
      }
    },

    async setMode(newMode) {
      this.mode = newMode;
      await this.saveConfig();
    },

    async saveConfig() {
      await updateSentinelConfig({
        symbols: this.symbols,
        mode: this.mode,
        take_profit_pct: this.takeProfit,
        stop_loss_pct: this.stopLoss,
        poll_interval: this.pollInterval
      });
    },

    async triggerInstantDecision(symbol, name) {
      this.evaluating = true;
      try {
        const decision = await quickEvaluateSentinel(symbol, name);
        if (decision) {
          this.playChime(decision.action);
          this.decisions.unshift(decision);
        }
        return decision;
      } finally {
        this.evaluating = false;
      }
    },

    handleSentinelEvent(eventData) {
      if (eventData.type === 'decision' && eventData.decision) {
        const d = eventData.decision;
        this.decisions.unshift(d);
        this.playChime(d.action);
      }
    },

    playChime(action) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (action === 'BUY') {
          osc.frequency.setValueAtTime(523.25, now);
          osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.25);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        } else {
          osc.frequency.setValueAtTime(659.25, now);
          osc.frequency.exponentialRampToValueAtTime(440.00, now + 0.25);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        }
        osc.start(now);
        osc.stop(now + 0.36);
      } catch (e) {}
    }
  }
});
