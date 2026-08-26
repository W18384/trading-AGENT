<template>
  <header class="header-bar glass-card">
    <div class="brand-box">
      <div class="logo-icon">
        <i class="fa-solid fa-chart-line-up"></i>
      </div>
      <div class="brand-titles">
        <h1 class="brand-name">trading-AGENT</h1>
        <span class="brand-subtitle">多智能体 AI 量化投研与自动盯盘交易系统</span>
      </div>
    </div>

    <!-- 顶部状态指示与工具栏 -->
    <div class="header-tools">
      <!-- 盯盘状态胶囊 -->
      <button 
        class="tool-btn sentinel-indicator"
        :class="{ active: sentinelStore.isRunning }"
        @click="sentinelStore.isOpen = true"
      >
        <span class="status-dot"></span>
        <i class="fa-solid fa-radar"></i>
        <span>AI 实时盯盘 {{ sentinelStore.isRunning ? `(运行中·${sentinelStore.symbols.length}只)` : '(未启动)' }}</span>
      </button>

      <!-- 模拟交易按钮 -->
      <button class="tool-btn" @click="paperStore.isOpen = true">
        <i class="fa-solid fa-wallet text-amber"></i>
        <span>模拟盘: ¥{{ formattedAssets }}</span>
      </button>

      <!-- 系统设置按钮 -->
      <button class="tool-btn icon-only" @click="$emit('openSettings')" title="系统与风控配置">
        <i class="fa-solid fa-gear"></i>
      </button>

      <!-- 亮暗主题切换 -->
      <button class="tool-btn icon-only" @click="toggleTheme" :title="isDark ? '切换亮白主题' : '切换暗黑主题'">
        <i :class="isDark ? 'fa-solid fa-moon text-cyan' : 'fa-solid fa-sun text-amber'"></i>
      </button>
    </div>
  </header>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useSentinelStore } from '@/stores/sentinel';
import { usePaperStore } from '@/stores/paperTrading';

defineEmits(['openSettings']);

const sentinelStore = useSentinelStore();
const paperStore = usePaperStore();
const isDark = ref(true);

const formattedAssets = computed(() => {
  const a = paperStore.account.total_asset || 1000000;
  return Number(a).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
});

function toggleTheme() {
  isDark.value = !isDark.value;
  if (isDark.value) {
    document.body.classList.add('dark-theme');
    localStorage.setItem('xueqiu_theme', 'dark');
  } else {
    document.body.classList.remove('dark-theme');
    localStorage.setItem('xueqiu_theme', 'light');
  }
}

onMounted(() => {
  const saved = localStorage.getItem('xueqiu_theme');
  if (saved === 'light') {
    isDark.value = false;
    document.body.classList.remove('dark-theme');
  } else {
    isDark.value = true;
    document.body.classList.add('dark-theme');
  }
});
</script>

<style scoped>
.header-bar {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-radius: 0;
  border-left: none;
  border-right: none;
  border-top: none;
  z-index: 100;
}

.brand-box {
  display: flex;
  align-items: center;
  gap: 10px;
}

.logo-icon {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: linear-gradient(135deg, var(--accent-blue), var(--accent-cyan));
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.4);
}

.brand-name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.5px;
  color: var(--text-main);
  line-height: 1.2;
}

.brand-subtitle {
  font-size: 11px;
  color: var(--text-muted);
}

.header-tools {
  display: flex;
  align-items: center;
  gap: 10px;
}

.tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: var(--bg-card-sub);
  color: var(--text-main);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.tool-btn:hover {
  background: rgba(148, 163, 184, 0.15);
  border-color: var(--text-muted);
}

.tool-btn.icon-only {
  padding: 0;
  width: 32px;
  justify-content: center;
}

.sentinel-indicator {
  border-color: rgba(2, 132, 199, 0.3);
}

.sentinel-indicator.active {
  background: rgba(16, 185, 129, 0.12);
  border-color: rgba(16, 185, 129, 0.4);
  color: var(--stock-down);
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-muted);
}

.sentinel-indicator.active .status-dot {
  background: var(--stock-down);
  box-shadow: 0 0 8px var(--stock-down);
  animation: pulse 1.8s infinite;
}

@keyframes pulse {
  0% { opacity: 0.6; transform: scale(0.9); }
  50% { opacity: 1; transform: scale(1.15); }
  100% { opacity: 0.6; transform: scale(0.9); }
}
</style>
