import { defineStore } from 'pinia';
import { sendChatMessage, startDeepAnalysisSSE } from '@/api/chat';
import { useQuoteStore } from './quoteBus';

export const useChatStore = defineStore('chat', {
  state: () => ({
    sessionId: `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    messages: [
      {
        id: 'msg_init',
        sender: 'ai',
        text: '您好！我是 **trading-AGENT** 多智能体 AI 量化投研与自动盯盘助手。\n\n您可以随时在下方输入股票代码或简称（例如 **“600519”**、**“好想你”** 或 **“宁德时代”**），我将为您调取专业实时行情与微观盘口，并协同 **技术面、基本面、舆情、风控与量化裁决** 5 大专家智能体为您开展深度投研！',
        timestamp: new Date().toLocaleTimeString()
      }
    ],
    isStreaming: false,
    currentStockQuery: null,   // { symbol, stock_name, market_type, stock_card, prompt_text }
    activeAgentNode: '',
    agentStatuses: {
      technician: 'pending',     // 'pending' | 'running' | 'done' | 'error'
      fundamental: 'pending',
      sentiment: 'pending',
      risk: 'pending',
      arbitrator: 'pending'
    },
    latestReport: null,
    radarModalOpen: false,
    activeRadarData: null
  }),

  actions: {
    async sendMessage(text) {
      if (!text || !text.trim() || this.isStreaming) return;
      const userText = text.trim();

      // 1. 添加用户消息
      this.messages.push({
        id: `user_${Date.now()}`,
        sender: 'user',
        text: userText,
        timestamp: new Date().toLocaleTimeString()
      });

      // 2. 调用后端意图解析
      try {
        const res = await sendChatMessage(userText, this.sessionId);
        if (res.type === 'stock_confirmation') {
          this.currentStockQuery = res;
          // 注册股票至行情总线
          const quoteStore = useQuoteStore();
          quoteStore.registerSymbol(res.symbol);
          if (res.stock_card) {
            quoteStore.updateQuote(res.symbol, res.stock_card);
          }

          this.messages.push({
            id: `stock_${Date.now()}`,
            sender: 'ai',
            type: 'stock_card',
            stock: res.stock_card,
            promptText: res.prompt_text,
            timestamp: new Date().toLocaleTimeString()
          });
        } else {
          this.messages.push({
            id: `reply_${Date.now()}`,
            sender: 'ai',
            text: res.reply_text || '已收到您的信息。',
            timestamp: new Date().toLocaleTimeString()
          });
        }
      } catch (e) {
        this.messages.push({
          id: `err_${Date.now()}`,
          sender: 'ai',
          text: `⚠️ 处理请求时出错: ${e.message || '网络异常'}`,
          timestamp: new Date().toLocaleTimeString()
        });
      }
    },

    startDeepAnalysis(symbol, marketType = 'A股', customInstructions = '') {
      if (this.isStreaming) return;
      this.isStreaming = true;
      this.activeAgentNode = 'technician';
      this.agentStatuses = {
        technician: 'running',
        fundamental: 'pending',
        sentiment: 'pending',
        risk: 'pending',
        arbitrator: 'pending'
      };

      const msgId = `deep_${Date.now()}`;
      const streamMessage = {
        id: msgId,
        sender: 'ai',
        type: 'deep_analysis',
        symbol,
        marketType,
        nodeOutputs: {},
        isComplete: false,
        timestamp: new Date().toLocaleTimeString()
      };
      this.messages.push(streamMessage);

      startDeepAnalysisSSE(
        {
          symbol,
          market_type: marketType,
          session_id: this.sessionId,
          custom_instructions: customInstructions
        },
        (event) => {
          this.handleAnalysisEvent(streamMessage, event);
        },
        (err) => {
          this.isStreaming = false;
          streamMessage.isComplete = true;
          console.error('Deep analysis stream error:', err);
        },
        () => {
          this.isStreaming = false;
          streamMessage.isComplete = true;
        }
      );
    },

    handleAnalysisEvent(streamMessage, event) {
      const node = event.node;
      const data = event.data || {};

      if (node && this.agentStatuses[node] !== undefined) {
        this.activeAgentNode = node;
        this.agentStatuses[node] = 'done';
        // 激活下一个节点
        const keys = ['technician', 'fundamental', 'sentiment', 'risk', 'arbitrator'];
        const nextIdx = keys.indexOf(node) + 1;
        if (nextIdx < keys.length) {
          this.agentStatuses[keys[nextIdx]] = 'running';
        }
      }

      if (node && data) {
        streamMessage.nodeOutputs[node] = data;
        if (node === 'arbitrator' && data.final_decision) {
          this.latestReport = data.final_decision;
          if (data.final_decision.alpha_factors) {
            this.activeRadarData = data.final_decision.alpha_factors;
          }
        }
      }
    },

    openRadar(radarData) {
      this.activeRadarData = radarData;
      this.radarModalOpen = true;
    },

    closeRadar() {
      this.radarModalOpen = false;
    }
  }
});
