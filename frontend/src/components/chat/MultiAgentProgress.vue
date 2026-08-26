<template>
  <div class="agent-workflow-card glass-card">
    <div class="workflow-header">
      <div class="header-title">
        <i class="fa-solid fa-microchip text-cyan"></i>
        <span>多智能体深度投研引擎</span>
        <span class="stock-pill font-mono">{{ message.symbol }}</span>
      </div>
      <div class="status-indicator">
        <span v-if="!message.isComplete" class="running-text">
          <i class="fa-solid fa-spinner fa-spin text-cyan"></i> 正在深度推演中...
        </span>
        <span v-else class="done-text text-green font-bold">
          <i class="fa-solid fa-circle-check"></i> 投研完成
        </span>
      </div>
    </div>

    <!-- 5 大智能体阶段步进条 -->
    <div class="agent-steps-bar">
      <div 
        v-for="step in steps" 
        :key="step.key"
        class="step-node"
        :class="getStepClass(step.key)"
      >
        <div class="node-icon">
          <i :class="step.icon"></i>
        </div>
        <div class="node-label">{{ step.label }}</div>
      </div>
    </div>

    <!-- 阶段输出折叠列表 -->
    <div class="agent-outputs">
      <!-- 最终裁决报告 (当完成时显著呈现) -->
      <div v-if="message.nodeOutputs?.arbitrator" class="decision-report-box">
        <div class="report-header">
          <div class="report-action">
            <span class="action-tag" :class="actionClass">
              {{ actionText }}
            </span>
            <span class="conf-text font-mono">置信度: {{ arbitratorData.confidence || 85 }}%</span>
          </div>
          <button 
            v-if="arbitratorData.alpha_factors"
            class="btn btn-outline btn-xs" 
            @click="chatStore.openRadar(arbitratorData.alpha_factors)"
          >
            <i class="fa-solid fa-chart-pie text-purple"></i> 查看 Alpha 因子雷达
          </button>
        </div>

        <div class="report-summary">
          <strong>【综合研判结论】:</strong> {{ arbitratorData.summary || arbitratorData.decision_reason }}
        </div>

        <!-- 目标与止损药丸 -->
        <div class="report-pills font-mono" v-if="arbitratorData.target_price">
          <span class="pill target">目标止盈: ¥{{ arbitratorData.target_price }}</span>
          <span class="pill stoploss">风控止损: ¥{{ arbitratorData.stop_loss_price }}</span>
          <span class="pill pos">建议仓位: {{ arbitratorData.suggested_position || '30%' }}</span>
        </div>
      </div>

      <!-- 其他 4 个维度的详细折叠推演 -->
      <div class="sub-nodes-list">
        <details v-if="message.nodeOutputs?.technician" class="node-details">
          <summary><i class="fa-solid fa-chart-line text-cyan"></i> 技术面量化推演结论</summary>
          <div class="node-content font-mono">{{ message.nodeOutputs.technician.reasoning || message.nodeOutputs.technician }}</div>
        </details>

        <details v-if="message.nodeOutputs?.fundamental" class="node-details">
          <summary><i class="fa-solid fa-building-columns text-amber"></i> 基本面与财报估值结论</summary>
          <div class="node-content font-mono">{{ message.nodeOutputs.fundamental.reasoning || message.nodeOutputs.fundamental }}</div>
        </details>

        <details v-if="message.nodeOutputs?.sentiment" class="node-details">
          <summary><i class="fa-solid fa-newspaper text-purple"></i> 舆情消息面与资金博弈结论</summary>
          <div class="node-content font-mono">{{ message.nodeOutputs.sentiment.reasoning || message.nodeOutputs.sentiment }}</div>
        </details>

        <details v-if="message.nodeOutputs?.risk" class="node-details">
          <summary><i class="fa-solid fa-shield-halved text-red"></i> 风控合规审查与极限下行测算</summary>
          <div class="node-content font-mono">{{ message.nodeOutputs.risk.reasoning || message.nodeOutputs.risk }}</div>
        </details>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useChatStore } from '@/stores/chat';

const props = defineProps({
  message: {
    type: Object,
    required: true
  }
});

const chatStore = useChatStore();

const steps = [
  { key: 'technician', label: '技术量化', icon: 'fa-solid fa-chart-line' },
  { key: 'fundamental', label: '基本估值', icon: 'fa-solid fa-building-columns' },
  { key: 'sentiment', label: '舆情情绪', icon: 'fa-solid fa-newspaper' },
  { key: 'risk', label: '风控审查', icon: 'fa-solid fa-shield-halved' },
  { key: 'arbitrator', label: '决策裁决', icon: 'fa-solid fa-gavel' }
];

function getStepClass(key) {
  if (props.message.nodeOutputs?.[key]) return 'done';
  if (chatStore.activeAgentNode === key && !props.message.isComplete) return 'running';
  return 'pending';
}

const arbitratorData = computed(() => {
  return props.message.nodeOutputs?.arbitrator?.final_decision || props.message.nodeOutputs?.arbitrator || {};
});

const actionClass = computed(() => {
  const act = arbitratorData.value.action || 'BUY';
  return act === 'BUY' ? 'buy' : (act === 'SELL' ? 'sell' : 'hold');
});

const actionText = computed(() => {
  const act = arbitratorData.value.action || 'BUY';
  return act === 'BUY' ? '🚀 建议买入' : (act === 'SELL' ? '⚠️ 建议卖出/减仓' : '⏸️ 建议观望');
});
</script>

<style scoped>
.agent-workflow-card {
  margin-top: 10px;
  padding: 14px;
  border-radius: 10px;
  background: var(--bg-card-sub);
  border: 1px solid var(--border-color);
}

.workflow-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-main);
}

.stock-pill {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.15);
  color: var(--text-muted);
}

.agent-steps-bar {
  display: flex;
  justify-content: space-between;
  position: relative;
  margin: 12px 0 16px;
  padding: 0 10px;
}

.agent-steps-bar::before {
  content: '';
  position: absolute;
  top: 14px;
  left: 20px;
  right: 20px;
  height: 2px;
  background: var(--border-color);
  z-index: 1;
}

.step-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  position: relative;
  z-index: 2;
}

.node-icon {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-card);
  border: 2px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: var(--text-muted);
  transition: all 0.25s ease;
}

.node-label {
  font-size: 11px;
  color: var(--text-muted);
  font-weight: 500;
}

.step-node.running .node-icon {
  border-color: var(--accent-cyan);
  color: var(--accent-cyan);
  box-shadow: 0 0 10px var(--accent-cyan);
  animation: spinNode 2s infinite linear;
}
.step-node.running .node-label {
  color: var(--accent-cyan);
  font-weight: 700;
}

.step-node.done .node-icon {
  background: var(--accent-blue);
  border-color: var(--accent-blue);
  color: #ffffff;
}
.step-node.done .node-label {
  color: var(--text-main);
}

.decision-report-box {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 12px;
  margin-bottom: 10px;
}

.report-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.action-tag {
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 700;
}
.action-tag.buy { background: rgba(235, 51, 35, 0.12); color: var(--stock-up); }
.action-tag.sell { background: rgba(5, 150, 105, 0.12); color: var(--stock-down); }
.action-tag.hold { background: rgba(148, 163, 184, 0.15); color: var(--text-muted); }

.report-summary {
  font-size: 12.5px;
  line-height: 1.6;
  margin-bottom: 8px;
}

.report-pills {
  display: flex;
  gap: 8px;
  font-size: 11px;
}

.pill {
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 600;
}
.pill.target { background: rgba(235, 51, 35, 0.1); color: var(--stock-up); }
.pill.stoploss { background: rgba(5, 150, 105, 0.1); color: var(--stock-down); }
.pill.pos { background: rgba(37, 99, 235, 0.1); color: var(--accent-blue); }

.node-details {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 6px 10px;
  margin-top: 6px;
  font-size: 12px;
}

.node-details summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--text-secondary);
}

.node-content {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--border-color);
  color: var(--text-muted);
  font-size: 11.5px;
  line-height: 1.5;
  white-space: pre-wrap;
}
</style>
