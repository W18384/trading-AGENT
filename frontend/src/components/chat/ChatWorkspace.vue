<template>
  <main class="chat-workspace">
    <!-- 顶部消息流滚动区域 -->
    <div class="chat-messages" ref="messagesContainer">
      <div 
        v-for="msg in chatStore.messages" 
        :key="msg.id"
        class="message-row"
        :class="msg.sender === 'user' ? 'user-row' : 'ai-row'"
      >
        <div class="avatar">
          <i :class="msg.sender === 'user' ? 'fa-solid fa-user' : 'fa-solid fa-robot'"></i>
        </div>

        <div class="message-bubble glass-card">
          <div class="bubble-header">
            <span>{{ msg.sender === 'user' ? '我' : 'AI 智能投研助手' }}</span>
            <span class="time-meta font-mono">{{ msg.timestamp }}</span>
          </div>

          <!-- 普通文本 / Markdown 解析 -->
          <div v-if="msg.text" class="bubble-text" v-html="renderMarkdown(msg.text)"></div>

          <!-- 12 格金融指标确认卡片 -->
          <StockConfirmCard 
            v-if="msg.type === 'stock_card' && msg.stock" 
            :stock="msg.stock"
            @openChart="(sym, name) => $emit('openChart', sym, name)"
            @startAnalysis="(sym, mType) => chatStore.startDeepAnalysis(sym, mType)"
          />

          <!-- 5 智能体深度投研推演流 -->
          <MultiAgentProgress 
            v-if="msg.type === 'deep_analysis'" 
            :message="msg" 
          />
        </div>
      </div>
    </div>

    <!-- 底部输入框与快捷提示 -->
    <div class="chat-input-panel glass-card">
      <div class="input-form">
        <textarea
          ref="textareaRef"
          v-model="inputQuery"
          class="chat-textarea"
          placeholder="输入股票名称/代码开展深度投研（例如：600519、好想你、宁德时代）..."
          rows="1"
          @keydown.enter.prevent="handleEnter"
        ></textarea>
        <button 
          class="send-btn btn btn-primary"
          :disabled="!inputQuery.trim() || chatStore.isStreaming"
          @click="submitMessage"
        >
          <i v-if="chatStore.isStreaming" class="fa-solid fa-spinner fa-spin"></i>
          <i v-else class="fa-solid fa-arrow-up"></i>
        </button>
      </div>

      <div class="input-footer-tips">
        <span><i class="fa-solid fa-lightbulb text-amber"></i> 提示：按 Enter 发送，Shift + Enter 换行 | 自动提取股票代码并开启 5 智能体协同推演</span>
      </div>
    </div>
  </main>
</template>

<script setup>
import { ref, nextTick, watch } from 'vue';
import { marked } from 'marked';
import { useChatStore } from '@/stores/chat';
import StockConfirmCard from './StockConfirmCard.vue';
import MultiAgentProgress from './MultiAgentProgress.vue';

defineEmits(['openChart']);

const chatStore = useChatStore();
const inputQuery = ref('');
const messagesContainer = ref(null);
const textareaRef = ref(null);

function renderMarkdown(text) {
  if (!text) return '';
  return marked.parse(text);
}

function scrollToBottom() {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
    }
  });
}

watch(() => chatStore.messages.length, scrollToBottom);
watch(() => chatStore.messages[chatStore.messages.length - 1]?.nodeOutputs, scrollToBottom, { deep: true });

function handleEnter(e) {
  if (e.shiftKey) {
    inputQuery.value += '\n';
  } else {
    submitMessage();
  }
}

function submitMessage() {
  if (!inputQuery.value.trim() || chatStore.isStreaming) return;
  const q = inputQuery.value;
  inputQuery.value = '';
  chatStore.sendMessage(q);
  scrollToBottom();
}
</script>

<style scoped>
.chat-workspace {
  flex: 1;
  height: calc(100vh - 56px);
  display: flex;
  flex-direction: column;
  position: relative;
  background: var(--bg-base);
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.message-row {
  display: flex;
  gap: 12px;
  max-width: 860px;
  width: 100%;
}

.user-row {
  margin-left: auto;
  flex-direction: row-reverse;
}

.ai-row {
  margin-right: auto;
}

.avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  color: var(--text-muted);
  flex-shrink: 0;
}

.user-row .avatar {
  background: var(--accent-blue);
  color: #ffffff;
  border: none;
}

.ai-row .avatar {
  background: linear-gradient(135deg, #0284c7, #2563eb);
  color: #ffffff;
  border: none;
}

.message-bubble {
  flex: 1;
  padding: 14px 16px;
  border-radius: 12px;
}

.user-row .message-bubble {
  background: var(--accent-blue);
  color: #ffffff;
  border-color: var(--accent-blue);
}

.bubble-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
  opacity: 0.85;
}

.time-meta {
  font-size: 10.5px;
  opacity: 0.7;
}

.bubble-text {
  font-size: 13.5px;
  line-height: 1.65;
}

.bubble-text :deep(p) {
  margin-bottom: 8px;
}
.bubble-text :deep(p:last-child) {
  margin-bottom: 0;
}
.bubble-text :deep(strong) {
  color: var(--accent-cyan);
}
.user-row .bubble-text :deep(strong) {
  color: #ffffff;
  text-decoration: underline;
}

.chat-input-panel {
  padding: 12px 20px 16px;
  border-radius: 0;
  border-left: none;
  border-right: none;
  border-bottom: none;
}

.input-form {
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--bg-input);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 6px 10px 6px 14px;
}

.chat-textarea {
  flex: 1;
  background: transparent;
  border: none;
  color: var(--text-main);
  font-size: 13.5px;
  resize: none;
  outline: none;
  font-family: inherit;
  line-height: 1.5;
  height: 28px;
}

.send-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: 8px;
}

.input-footer-tips {
  display: flex;
  align-items: center;
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--text-muted);
}
</style>
