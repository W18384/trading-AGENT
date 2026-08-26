<template>
  <div v-if="visible" class="modal-overlay" style="z-index: 1300;" @click.self="$emit('close')">
    <div class="settings-card glass-card">
      <div class="modal-header">
        <div class="header-title">
          <i class="fa-solid fa-gear text-cyan"></i>
          <span>系统投研与多智能体模型参数配置</span>
        </div>
        <button class="close-btn" @click="$emit('close')">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="settings-body">
        <div class="form-group">
          <label class="form-lbl">LLM 模型提供商 / 架构</label>
          <select v-model="form.provider" class="form-select">
            <option value="deepseek">DeepSeek (V3 / R1 深度推演)</option>
            <option value="openai">OpenAI (GPT-4o / o1)</option>
            <option value="qwen">阿里通义千问 (Qwen-Max)</option>
            <option value="local">Local Ollama / vLLM</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-lbl">API Key 授权秘钥</label>
          <input v-model="form.apiKey" type="password" class="form-input" placeholder="sk-..." />
        </div>

        <div class="form-group">
          <label class="form-lbl">风控止损阈值 (默认 %)</label>
          <input v-model.number="form.stopLossPct" type="number" step="0.5" class="form-input" />
        </div>

        <div class="form-group">
          <label class="form-lbl">动态止盈阈值 (默认 %)</label>
          <input v-model.number="form.takeProfitPct" type="number" step="0.5" class="form-input" />
        </div>

        <div class="modal-footer">
          <button class="btn btn-outline btn-sm" @click="$emit('close')">取消</button>
          <button class="btn btn-primary btn-sm" @click="handleSave">保存配置</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';

defineProps({
  visible: Boolean
});

const emit = defineEmits(['close']);

const form = ref({
  provider: 'deepseek',
  apiKey: 'sk-d901***',
  stopLossPct: 2.0,
  takeProfitPct: 3.5
});

function handleSave() {
  window.alert('✅ 系统与多智能体参数已成功保存！');
  emit('close');
}
</script>

<style scoped>
.settings-card {
  width: 440px;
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
  font-size: 14px;
  font-weight: 700;
}

.close-btn {
  background: transparent;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
}

.settings-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-lbl {
  font-size: 12px;
  color: var(--text-secondary);
}

.form-input, .form-select {
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: var(--bg-input);
  color: var(--text-main);
  outline: none;
  font-size: 13px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 10px;
}
</style>
