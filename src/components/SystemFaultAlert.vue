<template>
  <transition name="fault-toast-slide">
    <div
      v-if="visible"
      class="system-fault-toast"
      :class="severityClass"
      role="alert"
      aria-live="assertive"
    >
      <div class="fault-accent-bar"></div>

      <div class="fault-header">
        <div class="fault-header-left">
          <span class="fault-status-icon" :class="severityClass">
            <svg v-if="isRecoveredMode" viewBox="0 0 24 24" fill="currentColor">
              <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L1 21h22L12 2zm0 3.45L19.53 19H4.47L12 5.45zM11 16h2v2h-2zm0-6h2v4h-2z" />
            </svg>
          </span>
          <span class="fault-title">{{ headerTitle }}</span>
          <span v-if="modeLabel && !isRecoveredMode" class="fault-mode-badge">{{ modeLabel }}</span>
        </div>

        <button class="fault-close-btn" type="button" title="关闭提示" @click="handleClose">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
          </svg>
        </button>
      </div>

      <div class="fault-body">
        <!-- 主摘要 -->
        <div class="fault-summary">
          <span v-if="hasActiveFault && displayErrorCode" class="fault-code-pill">
            {{ displayErrorCode }}
          </span>
          <span class="fault-summary-text">{{ summaryText }}</span>
        </div>

        <!-- 故障明细列表 -->
        <div v-if="hasActiveFault && faultList.length > 0" class="fault-list">
          <div v-for="(item, idx) in faultList" :key="`${item.code}_${item.sensor}_${idx}`" class="fault-item">
            <div class="fault-item-left">
              <span class="fault-item-code">{{ item.code || '--' }}</span>
              <span class="fault-item-name">{{ item.name || getSensorName(item.sensor) }}</span>
              <span class="fault-item-tag" :class="item.stop === 1 ? 'tag-stop' : 'tag-report'">
                {{ item.stop === 1 ? '已停车' : '仅上报' }}
              </span>
            </div>
            <span class="fault-item-duration">{{ formatDuration(item.duration) }}</span>
          </div>
        </div>

        <!-- 场景引导提示 -->
        <div v-if="guidanceText" class="fault-guidance" :class="guidanceLevelClass">
          {{ guidanceText }}
        </div>

        <!-- 等待人工恢复操作按钮 -->
        <div v-if="canResumeFromPause" class="fault-actions">
          <button
            type="button"
            class="fault-resume-btn"
            :disabled="resuming"
            @click="handleResumeNav"
          >
            {{ resuming ? '恢复中...' : '确认恢复行驶' }}
          </button>
          <span v-if="resumeError" class="fault-resume-error">{{ resumeError }}</span>
        </div>
      </div>

      <div class="fault-footer">
        <span class="fault-footer-robot">
          {{ displayRobotId ? `设备：${displayRobotId}` : '系统监控' }}
        </span>
        <span class="fault-footer-time">{{ formattedTime }}</span>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useRobotStore } from '../stores/robot'
import { useDeviceStore } from '../stores/device'
import { navigationApi } from '../api/services'
import type { SystemFaultData } from '../composables/useRobotWebSocket'

const route = useRoute()
const robotStore = useRobotStore()
const deviceStore = useDeviceStore()

const dismissedSignature = ref<string | null>(null)
const showRecoveredToast = ref(false)
const hadActiveEpisode = ref(false)
const resuming = ref(false)
const resumeError = ref('')

let recoveredTimer: ReturnType<typeof setTimeout> | null = null

const clearRecoveredTimer = () => {
  if (recoveredTimer !== null) {
    clearTimeout(recoveredTimer)
    recoveredTimer = null
  }
}

const faultData = computed(() => robotStore.systemFault)

const isFaultActive = (data: SystemFaultData | null): boolean => {
  if (!data) return false
  const code = data.error_code
  const hasCode = code !== 0 && code !== '0' && code !== '' && code !== null && code !== undefined
  return hasCode || (Array.isArray(data.faults) && data.faults.length > 0)
}

const buildFaultSignature = (data: SystemFaultData | null): string => {
  if (!data) return ''
  const codes = Array.isArray(data.faults)
    ? data.faults.map(f => `${f.code}:${f.sensor}:${f.stop}`).sort().join(',')
    : ''
  return `${String(data.error_code ?? 0)}|${data.stop}|${data.wait_resume}|${codes}`
}

const hasActiveFault = computed(() => isFaultActive(faultData.value))
const isWaitResume = computed(() => (faultData.value?.wait_resume ?? 0) === 1)
const isRecoveredMode = computed(() => showRecoveredToast.value && !hasActiveFault.value && !isWaitResume.value)
const currentSignature = computed(() => buildFaultSignature(faultData.value))

const visible = computed(() => {
  if (route.path === '/login') return false
  if (isRecoveredMode.value) return true
  if (!faultData.value) return false
  if (!hasActiveFault.value && !isWaitResume.value) return false
  if (dismissedSignature.value && dismissedSignature.value === currentSignature.value) {
    return false
  }
  return true
})

const severityClass = computed(() => {
  if (isRecoveredMode.value) return 'is-recovered'
  if (hasActiveFault.value && faultData.value?.stop === 1) return 'is-danger'
  return 'is-warning'
})

const headerTitle = computed(() => {
  if (isRecoveredMode.value) return '系统故障已恢复'
  if (hasActiveFault.value) {
    return faultData.value?.stop === 1 ? '系统故障 · 已停车' : '系统故障警示'
  }
  if (isWaitResume.value) return '故障已恢复 · 等待确认'
  return '系统故障警示'
})

const modeLabel = computed(() => {
  const mode = String(faultData.value?.mode || '').toLowerCase()
  const map: Record<string, string> = {
    map: '地图定位',
    ins: 'INS',
    msf: '融合定位',
  }
  return map[mode] || (faultData.value?.mode ? String(faultData.value.mode) : '')
})

const faultList = computed(() => faultData.value?.faults || [])

const displayErrorCode = computed(() => {
  const code = faultData.value?.error_code
  if (code === 0 || code === '0' || code === '' || code === null || code === undefined) {
    return faultList.value[0]?.code || ''
  }
  return String(code)
})

const summaryText = computed(() => {
  if (isRecoveredMode.value) {
    return '全部故障已解除，系统恢复正常。'
  }
  if (hasActiveFault.value) {
    if (faultData.value?.error_msg) return faultData.value.error_msg
    const first = faultList.value[0]
    if (first) return `${first.name || getSensorName(first.sensor)}异常`
    return '检测到系统故障'
  }
  if (isWaitResume.value) {
    return '传感器数据已恢复，车辆处于暂停状态，请确认现场安全后恢复行驶。'
  }
  return ''
})

const hasCode = (target: string): boolean => {
  if (!faultData.value) return false
  if (String(faultData.value.error_code) === target) return true
  return faultList.value.some(f => f.code === target)
}

const guidanceText = computed(() => {
  if (isRecoveredMode.value) return ''
  if (hasCode('E605')) {
    return '导航进程意外退出，不会自动恢复，请先关闭导航再重新启动。'
  }
  if (hasCode('E606')) {
    return '传感器已恢复，定位稳定性校验中，车辆暂保持停车。'
  }
  if (robotStore.systemFaultHighRiskHint) {
    return robotStore.systemFaultHighRiskHint
  }
  return ''
})

const guidanceLevelClass = computed(() => {
  if (hasCode('E605') || robotStore.systemFaultHighRiskHint) return 'is-high-risk'
  return 'is-info'
})

const canResumeFromPause = computed(() => {
  return !isRecoveredMode.value && !hasActiveFault.value && isWaitResume.value
})

const displayRobotId = computed(() => {
  return faultData.value?.robot_id || deviceStore.selectedRobotId || ''
})

const formattedTime = computed(() => {
  const ts = faultData.value?.timestamp
  if (!ts || !Number.isFinite(Number(ts))) return ''
  const num = Number(ts)
  const ms = num > 1e12 ? num : num * 1000
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
})

const getSensorName = (sensor: string): string => {
  const map: Record<string, string> = {
    hesai: '主雷达',
    mid360: 'Mid-360',
    imu: 'IMU',
    gps: 'GPS 串口',
    navigation: '导航进程',
    localization: '定位状态',
  }
  return map[sensor] || sensor || '未知模块'
}

const formatDuration = (seconds: number): string => {
  const val = Number(seconds)
  if (!Number.isFinite(val) || val < 0) return '0.0s'
  if (val < 60) return `${val.toFixed(1)}s`
  const mins = Math.floor(val / 60)
  const secs = Math.floor(val % 60)
  return `${mins}分${secs}秒`
}

const handleClose = () => {
  if (isRecoveredMode.value) {
    clearRecoveredTimer()
    showRecoveredToast.value = false
    hadActiveEpisode.value = false
    return
  }
  dismissedSignature.value = currentSignature.value
}

const handleResumeNav = async () => {
  const robotId = displayRobotId.value
  if (!robotId) {
    resumeError.value = '未选择设备，无法发送恢复指令'
    return
  }
  resuming.value = true
  resumeError.value = ''
  try {
    await navigationApi.pauseNavigation(robotId, { action: 0 })
  } catch (err) {
    console.error('[SystemFaultAlert] 恢复行驶失败:', err)
    resumeError.value = '恢复指令发送失败，请重试'
  } finally {
    resuming.value = false
  }
}

watch(
  () => robotStore.systemFault,
  (next) => {
    if (!next) {
      clearRecoveredTimer()
      showRecoveredToast.value = false
      hadActiveEpisode.value = false
      dismissedSignature.value = null
      resumeError.value = ''
      return
    }

    const active = isFaultActive(next)
    const waiting = next.wait_resume === 1

    if (active || waiting) {
      clearRecoveredTimer()
      showRecoveredToast.value = false
      hadActiveEpisode.value = true
      const sig = buildFaultSignature(next)
      if (dismissedSignature.value && dismissedSignature.value !== sig) {
        dismissedSignature.value = null
      }
      if (!waiting) {
        resumeError.value = ''
      }
      return
    }

    // 已恢复（无故障且无需等待确认）
    dismissedSignature.value = null
    resumeError.value = ''
    if (hadActiveEpisode.value) {
      showRecoveredToast.value = true
      clearRecoveredTimer()
      recoveredTimer = setTimeout(() => {
        showRecoveredToast.value = false
        hadActiveEpisode.value = false
        recoveredTimer = null
      }, 3500)
    }
  }
)

onUnmounted(() => {
  clearRecoveredTimer()
})
</script>

<style scoped>
.system-fault-toast {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 9998;
  width: 400px;
  max-width: calc(100vw - 32px);
  background: rgba(19, 31, 51, 0.96);
  border-radius: 10px;
  border: 1px solid rgba(255, 77, 79, 0.45);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 20px rgba(255, 77, 79, 0.18);
  backdrop-filter: blur(10px);
  overflow: hidden;
  color: #e6f1ff;
}

.system-fault-toast.is-warning {
  border-color: rgba(250, 173, 20, 0.5);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 20px rgba(250, 173, 20, 0.16);
}

.system-fault-toast.is-recovered {
  border-color: rgba(82, 196, 26, 0.5);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 20px rgba(82, 196, 26, 0.16);
}

.fault-accent-bar {
  height: 3px;
  width: 100%;
  background: linear-gradient(90deg, #ff4d4f 0%, #ff7875 100%);
}

.system-fault-toast.is-warning .fault-accent-bar {
  background: linear-gradient(90deg, #faad14 0%, #ffd666 100%);
}

.system-fault-toast.is-recovered .fault-accent-bar {
  background: linear-gradient(90deg, #52c41a 0%, #95de64 100%);
}

.fault-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px 10px;
  border-bottom: 1px solid rgba(103, 213, 253, 0.12);
}

.fault-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.fault-status-icon {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.fault-status-icon.is-danger {
  background: rgba(255, 77, 79, 0.18);
  color: #ff4d4f;
  animation: faultPulse 1.4s ease-in-out infinite;
}

.fault-status-icon.is-warning {
  background: rgba(250, 173, 20, 0.18);
  color: #faad14;
}

.fault-status-icon.is-recovered {
  background: rgba(82, 196, 26, 0.18);
  color: #52c41a;
}

.fault-status-icon svg {
  width: 15px;
  height: 15px;
}

@keyframes faultPulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(255, 77, 79, 0.45);
  }
  50% {
    box-shadow: 0 0 0 6px rgba(255, 77, 79, 0);
  }
}

.fault-title {
  font-size: 15px;
  font-weight: 600;
  color: #ffffff;
  white-space: nowrap;
}

.system-fault-toast.is-danger .fault-title {
  color: #ff7875;
}

.system-fault-toast.is-warning .fault-title {
  color: #ffd666;
}

.system-fault-toast.is-recovered .fault-title {
  color: #95de64;
}

.fault-mode-badge {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(103, 213, 253, 0.14);
  border: 1px solid rgba(103, 213, 253, 0.3);
  color: #8be0ff;
  white-space: nowrap;
}

.fault-close-btn {
  background: transparent;
  border: none;
  color: rgba(255, 255, 255, 0.55);
  cursor: pointer;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.fault-close-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.fault-close-btn svg {
  width: 15px;
  height: 15px;
}

.fault-body {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.fault-summary {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  line-height: 1.5;
}

.fault-code-pill {
  font-size: 12px;
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 4px;
  background: rgba(255, 77, 79, 0.2);
  border: 1px solid rgba(255, 77, 79, 0.45);
  color: #ff9c9e;
  flex-shrink: 0;
  margin-top: 1px;
}

.system-fault-toast.is-warning .fault-code-pill {
  background: rgba(250, 173, 20, 0.2);
  border-color: rgba(250, 173, 20, 0.45);
  color: #ffd666;
}

.fault-summary-text {
  font-size: 14px;
  color: #f0f6fc;
  word-break: break-word;
}

.fault-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 180px;
  overflow-y: auto;
  padding: 8px 10px;
  background: rgba(10, 20, 34, 0.6);
  border: 1px solid rgba(24, 52, 74, 0.9);
  border-radius: 8px;
}

.fault-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.fault-item-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.fault-item-code {
  color: #8be0ff;
  font-weight: 600;
  font-family: Consolas, Monaco, monospace;
}

.fault-item-name {
  color: #e6f1ff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fault-item-tag {
  font-size: 11px;
  padding: 1px 5px;
  border-radius: 3px;
  flex-shrink: 0;
}

.fault-item-tag.tag-stop {
  background: rgba(255, 77, 79, 0.22);
  color: #ff7875;
}

.fault-item-tag.tag-report {
  background: rgba(250, 173, 20, 0.2);
  color: #ffd666;
}

.fault-item-duration {
  color: rgba(255, 255, 255, 0.68);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.fault-guidance {
  font-size: 12px;
  line-height: 1.5;
  padding: 8px 10px;
  border-radius: 6px;
}

.fault-guidance.is-high-risk {
  background: rgba(255, 77, 79, 0.14);
  border: 1px solid rgba(255, 77, 79, 0.35);
  color: #ffb8b8;
}

.fault-guidance.is-info {
  background: rgba(250, 173, 20, 0.12);
  border: 1px solid rgba(250, 173, 20, 0.3);
  color: #ffe58f;
}

.fault-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.fault-resume-btn {
  padding: 7px 14px;
  border-radius: 6px;
  border: none;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  color: #0b1623;
  background: linear-gradient(135deg, #faad14 0%, #ffc53d 100%);
  box-shadow: 0 2px 10px rgba(250, 173, 20, 0.3);
  transition: all 0.2s ease;
}

.fault-resume-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #ffc53d 0%, #faad14 100%);
  transform: translateY(-1px);
}

.fault-resume-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.fault-resume-error {
  font-size: 12px;
  color: #ff7875;
}

.fault-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px 10px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
  border-top: 1px solid rgba(103, 213, 253, 0.08);
  background: rgba(8, 16, 28, 0.35);
}

.fault-toast-slide-enter-active,
.fault-toast-slide-leave-active {
  transition: all 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.fault-toast-slide-enter-from,
.fault-toast-slide-leave-to {
  opacity: 0;
  transform: translateX(32px);
}
</style>
