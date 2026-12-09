<template>
  <div
    ref="panelRef"
    class="fullscreen-teleop-panel"
    :class="{ 'is-dragging': isPanelDragging, 'is-active': isTeleopActive }"
    :style="panelStyle"
    @mousedown="startPanelDrag"
    @click.stop
  >
    <!-- 顶部可拖拽抓手 -->
    <div class="teleop-drag-header">
      <div class="drag-handle-dots">
        <span></span><span></span><span></span>
        <span></span><span></span><span></span>
      </div>
      <div class="teleop-header-title">
        <span>无人车遥操作</span>
        <span class="teleop-status-dot" :class="{ active: isTeleopActive }"></span>
      </div>
    </div>

    <!-- 速度上限设置区域（线速度 / 角速度） -->
    <div class="teleop-speed-section" @mousedown.stop>
      <div class="speed-control-row">
        <div class="speed-label-row">
          <span class="speed-label">线速度上限</span>
          <span class="speed-unit">m/s</span>
        </div>
        <div class="speed-stepper">
          <button
            type="button"
            class="stepper-btn"
            title="减小线速度上限"
            :disabled="maxLinearSpeed <= MIN_SPEED"
            @click="adjustLinearSpeed(-SPEED_STEP)"
          >−</button>
          <input
            type="number"
            class="speed-input"
            :value="maxLinearSpeed.toFixed(1)"
            :min="MIN_SPEED"
            :max="MAX_LINEAR_SPEED"
            :step="SPEED_STEP"
            @change="onLinearInputChange"
          />
          <button
            type="button"
            class="stepper-btn"
            title="增大线速度上限"
            :disabled="maxLinearSpeed >= MAX_LINEAR_SPEED"
            @click="adjustLinearSpeed(SPEED_STEP)"
          >+</button>
        </div>
      </div>

      <div class="speed-control-row">
        <div class="speed-label-row">
          <span class="speed-label">角速度上限</span>
          <span class="speed-unit">rad/s</span>
        </div>
        <div class="speed-stepper">
          <button
            type="button"
            class="stepper-btn"
            title="减小角速度上限"
            :disabled="maxAngularSpeed <= MIN_SPEED"
            @click="adjustAngularSpeed(-SPEED_STEP)"
          >−</button>
          <input
            type="number"
            class="speed-input"
            :value="maxAngularSpeed.toFixed(1)"
            :min="MIN_SPEED"
            :max="MAX_ANGULAR_SPEED"
            :step="SPEED_STEP"
            @change="onAngularInputChange"
          />
          <button
            type="button"
            class="stepper-btn"
            title="增大角速度上限"
            :disabled="maxAngularSpeed >= MAX_ANGULAR_SPEED"
            @click="adjustAngularSpeed(SPEED_STEP)"
          >+</button>
        </div>
      </div>
    </div>

    <div class="teleop-divider"></div>

    <!-- 虚拟摇杆区（支持鼠标拖动 + 键盘 WASD 同步） -->
    <div class="teleop-joystick-section" @mousedown.stop>
      <div
        ref="joystickBaseRef"
        class="joystick-base"
        :class="{ 'is-pressed': isJoystickDragging || activeKeys.size > 0 }"
        @mousedown.prevent="startJoystickDrag"
      >
        <!-- 十字准星与内环装饰 -->
        <div class="joystick-crosshair-h"></div>
        <div class="joystick-crosshair-v"></div>
        <div class="joystick-inner-ring"></div>

        <!-- 四向指示与按键高亮 -->
        <span class="joy-dir joy-up" :class="{ active: currentCmd.v > 0 || activeKeys.has('w') }">
          前<small>W</small>
        </span>
        <span class="joy-dir joy-down" :class="{ active: currentCmd.v < 0 || activeKeys.has('s') }">
          后<small>S</small>
        </span>
        <span class="joy-dir joy-left" :class="{ active: knobOffset.x < -8 || activeKeys.has('a') }">
          左<small>A</small>
        </span>
        <span class="joy-dir joy-right" :class="{ active: knobOffset.x > 8 || activeKeys.has('d') }">
          右<small>D</small>
        </span>

        <!-- 中心摇柄球 -->
        <div
          class="joystick-knob"
          :class="{ 'is-dragging': isJoystickDragging || activeKeys.size > 0 }"
          :style="knobStyle"
        >
          <div class="joystick-knob-core"></div>
        </div>
      </div>

      <!-- 实时下发速度读数 -->
      <div class="teleop-readout">
        <div class="readout-item">
          <span class="readout-key">V</span>
          <span class="readout-val" :class="{ highlight: currentCmd.v !== 0 }">
            {{ currentCmd.v.toFixed(2) }}
          </span>
        </div>
        <div class="readout-sep"></div>
        <div class="readout-item">
          <span class="readout-key">W</span>
          <span class="readout-val" :class="{ highlight: currentCmd.w !== 0 }">
            {{ currentCmd.w.toFixed(2) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'

export interface TeleopCommandPayload {
  priority: number
  msg: {
    v: number
    w: number
  }
}

const props = withDefaults(defineProps<{
  /** 是否允许接收键盘 WASD 操控（通常在全屏显示时为 true） */
  keyboardEnabled?: boolean
  /** 拖动/按住期间定时发送指令间隔（ms），对齐 dxr-pc 默认 500ms */
  sendIntervalMs?: number
}>(), {
  keyboardEnabled: true,
  sendIntervalMs: 500
})

const emit = defineEmits<{
  (e: 'command', payload: TeleopCommandPayload): void
}>()

// ===== 速度范围常量 =====
const MIN_SPEED = 0.0
const MAX_LINEAR_SPEED = 1.5
const MAX_ANGULAR_SPEED = 1.0
const SPEED_STEP = 0.1
const JOYSTICK_MAX_RADIUS = 50 // 摇杆中心球最大偏移半径 (px)

const maxLinearSpeed = ref<number>(0.0)
const maxAngularSpeed = ref<number>(0.0)

const clampAndRound = (val: number, min: number, max: number) => {
  if (!Number.isFinite(val)) return min
  const clamped = Math.max(min, Math.min(max, val))
  return Math.round(clamped * 10) / 10
}

const adjustLinearSpeed = (delta: number) => {
  maxLinearSpeed.value = clampAndRound(maxLinearSpeed.value + delta, MIN_SPEED, MAX_LINEAR_SPEED)
  if (isTeleopActive.value) {
    recomputeFromKnob()
  }
}

const adjustAngularSpeed = (delta: number) => {
  maxAngularSpeed.value = clampAndRound(maxAngularSpeed.value + delta, MIN_SPEED, MAX_ANGULAR_SPEED)
  if (isTeleopActive.value) {
    recomputeFromKnob()
  }
}

const onLinearInputChange = (e: Event) => {
  const input = e.target as HTMLInputElement
  const next = clampAndRound(parseFloat(input.value), MIN_SPEED, MAX_LINEAR_SPEED)
  maxLinearSpeed.value = next
  input.value = next.toFixed(1)
  if (isTeleopActive.value) {
    recomputeFromKnob()
  }
}

const onAngularInputChange = (e: Event) => {
  const input = e.target as HTMLInputElement
  const next = clampAndRound(parseFloat(input.value), MIN_SPEED, MAX_ANGULAR_SPEED)
  maxAngularSpeed.value = next
  input.value = next.toFixed(1)
  if (isTeleopActive.value) {
    recomputeFromKnob()
  }
}

// ===== 面板拖拽逻辑（参考 dev 分支 fullscreen-ptz-panel） =====
const panelRef = ref<HTMLElement | null>(null)
const panelPos = ref<{ x: number; y: number } | null>(null)
const isPanelDragging = ref(false)
let panelDragStartX = 0
let panelDragStartY = 0
let panelStartLeft = 0
let panelStartTop = 0

const panelStyle = computed(() => {
  if (panelPos.value) {
    return {
      left: `${panelPos.value.x}px`,
      top: `${panelPos.value.y}px`,
      bottom: 'auto',
      transform: 'translateZ(0)'
    }
  }
  return { transform: 'translateZ(0)' }
})

const startPanelDrag = (e: MouseEvent) => {
  if (e.button !== 0) return
  const target = e.target as HTMLElement
  if (
    target &&
    (target.closest('button') ||
      target.closest('input') ||
      target.closest('.joystick-base'))
  ) {
    return
  }

  const panel = panelRef.value
  if (!panel) return

  isPanelDragging.value = true
  panelDragStartX = e.clientX
  panelDragStartY = e.clientY

  if (!panelPos.value) {
    const rect = panel.getBoundingClientRect()
    const parentRect = panel.parentElement?.getBoundingClientRect() ?? { left: 0, top: 0 }
    panelPos.value = {
      x: rect.left - parentRect.left,
      y: rect.top - parentRect.top
    }
  }
  panelStartLeft = panelPos.value.x
  panelStartTop = panelPos.value.y

  window.addEventListener('mousemove', onPanelDragMove)
  window.addEventListener('mouseup', stopPanelDrag)
}

const onPanelDragMove = (e: MouseEvent) => {
  if (!isPanelDragging.value || !panelRef.value) return
  const parent = panelRef.value.parentElement
  const parentW = parent ? parent.clientWidth : window.innerWidth
  const parentH = parent ? parent.clientHeight : window.innerHeight
  const panelW = panelRef.value.offsetWidth
  const panelH = panelRef.value.offsetHeight

  const nextX = panelStartLeft + (e.clientX - panelDragStartX)
  const nextY = panelStartTop + (e.clientY - panelDragStartY)

  panelPos.value = {
    x: Math.max(8, Math.min(parentW - panelW - 8, nextX)),
    y: Math.max(8, Math.min(parentH - panelH - 8, nextY))
  }
}

const stopPanelDrag = () => {
  isPanelDragging.value = false
  window.removeEventListener('mousemove', onPanelDragMove)
  window.removeEventListener('mouseup', stopPanelDrag)
}

// ===== 摇杆拖动 + WASD 键盘操控 + 定时下发 =====
const joystickBaseRef = ref<HTMLElement | null>(null)
const isJoystickDragging = ref(false)
const knobOffset = reactive({ x: 0, y: 0 }) // 屏幕坐标偏移：x 右正，y 下正
const currentCmd = reactive({ v: 0, w: 0 })
const activeKeys = reactive(new Set<string>())

let sendTimer: ReturnType<typeof setInterval> | null = null

const isTeleopActive = computed(() => isJoystickDragging.value || activeKeys.size > 0)

const knobStyle = computed(() => ({
  transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`
}))

/**
 * 将摇杆偏移量换算为 (v, w)
 * 对齐 dxr-pc yb.py：
 *   - 向上拖动为正线速度 v，向下为负
 *   - 前进及原地转向：向左为正角速度 (+w)，向右为负角速度 (-w)
 *   - 后退时角速度反向（模拟倒车打方向）
 */
const recomputeFromKnob = () => {
  const nx = knobOffset.x / JOYSTICK_MAX_RADIUS // [-1, 1] 右正
  const ny = -knobOffset.y / JOYSTICK_MAX_RADIUS // [-1, 1] 上正

  const v = Number((ny * maxLinearSpeed.value).toFixed(2))
  let w = Number((nx * maxAngularSpeed.value).toFixed(2))
  if (v >= 0) {
    w = -w
  }

  // 避免出现 -0
  currentCmd.v = Object.is(v, -0) ? 0 : v
  currentCmd.w = Object.is(w, -0) ? 0 : w
}

const emitCommand = (v: number, w: number) => {
  emit('command', {
    priority: 3,
    msg: {
      v: Number(v.toFixed(2)),
      w: Number(w.toFixed(2))
    }
  })
}

const startSendLoop = () => {
  // 按下即刻发一帧，随后按 sendIntervalMs 周期持续发送
  emitCommand(currentCmd.v, currentCmd.w)
  if (sendTimer) {
    clearInterval(sendTimer)
  }
  sendTimer = setInterval(() => {
    emitCommand(currentCmd.v, currentCmd.w)
  }, props.sendIntervalMs)
}

const stopSendLoopAndReset = (shouldEmitStop = true) => {
  if (sendTimer) {
    clearInterval(sendTimer)
    sendTimer = null
  }
  knobOffset.x = 0
  knobOffset.y = 0
  currentCmd.v = 0
  currentCmd.w = 0
  if (shouldEmitStop) {
    emitCommand(0, 0)
  }
}

const updateKnobByClientPoint = (clientX: number, clientY: number) => {
  const base = joystickBaseRef.value
  if (!base) return
  const rect = base.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2

  let dx = clientX - cx
  let dy = clientY - cy
  const dist = Math.hypot(dx, dy)
  if (dist > JOYSTICK_MAX_RADIUS) {
    const scale = JOYSTICK_MAX_RADIUS / dist
    dx *= scale
    dy *= scale
  }

  knobOffset.x = dx
  knobOffset.y = dy
  recomputeFromKnob()
}

const startJoystickDrag = (e: MouseEvent) => {
  if (e.button !== 0) return
  isJoystickDragging.value = true
  activeKeys.clear()
  updateKnobByClientPoint(e.clientX, e.clientY)
  startSendLoop()

  window.addEventListener('mousemove', onJoystickMouseMove)
  window.addEventListener('mouseup', stopJoystickDrag)
}

const onJoystickMouseMove = (e: MouseEvent) => {
  if (!isJoystickDragging.value) return
  updateKnobByClientPoint(e.clientX, e.clientY)
}

const stopJoystickDrag = () => {
  if (!isJoystickDragging.value) return
  isJoystickDragging.value = false
  window.removeEventListener('mousemove', onJoystickMouseMove)
  window.removeEventListener('mouseup', stopJoystickDrag)
  stopSendLoopAndReset(true)
}

// ===== 键盘 WASD 控制 =====
const WASD_KEYS = new Set(['w', 'a', 's', 'd'])

const isTypingElement = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}

const syncKnobFromKeys = () => {
  let dirX = 0
  let dirY = 0
  if (activeKeys.has('w')) dirY -= 1
  if (activeKeys.has('s')) dirY += 1
  if (activeKeys.has('a')) dirX -= 1
  if (activeKeys.has('d')) dirX += 1

  if (dirX === 0 && dirY === 0) {
    stopSendLoopAndReset(true)
    return
  }

  // 对角组合键归一化到圆周，避免超速
  const len = Math.hypot(dirX, dirY)
  knobOffset.x = (dirX / len) * JOYSTICK_MAX_RADIUS
  knobOffset.y = (dirY / len) * JOYSTICK_MAX_RADIUS
  recomputeFromKnob()
  startSendLoop()
}

const handleKeyDown = (e: KeyboardEvent) => {
  if (!props.keyboardEnabled) return
  if (isTypingElement(e.target)) return
  if (e.ctrlKey || e.metaKey || e.altKey) return

  const key = e.key.toLowerCase()
  if (!WASD_KEYS.has(key)) return

  e.preventDefault()
  if (isJoystickDragging.value) return
  if (activeKeys.has(key)) return

  activeKeys.add(key)
  syncKnobFromKeys()
}

const handleKeyUp = (e: KeyboardEvent) => {
  const key = e.key.toLowerCase()
  if (!WASD_KEYS.has(key)) return
  if (!activeKeys.has(key)) return

  activeKeys.delete(key)
  if (!isJoystickDragging.value) {
    syncKnobFromKeys()
  }
}

const handleWindowBlur = () => {
  const wasActive = isTeleopActive.value
  isJoystickDragging.value = false
  activeKeys.clear()
  window.removeEventListener('mousemove', onJoystickMouseMove)
  window.removeEventListener('mouseup', stopJoystickDrag)
  stopSendLoopAndReset(wasActive)
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('blur', handleWindowBlur)
})

onUnmounted(() => {
  const wasActive = isTeleopActive.value
  isJoystickDragging.value = false
  activeKeys.clear()
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('keyup', handleKeyUp)
  window.removeEventListener('blur', handleWindowBlur)
  window.removeEventListener('mousemove', onJoystickMouseMove)
  window.removeEventListener('mouseup', stopJoystickDrag)
  window.removeEventListener('mousemove', onPanelDragMove)
  window.removeEventListener('mouseup', stopPanelDrag)
  stopSendLoopAndReset(wasActive)
})
</script>

<style scoped>
/* 全屏模式下无人车遥操作工作台（风格对齐 dev 分支 fullscreen-ptz-panel） */
.fullscreen-teleop-panel {
  position: absolute;
  left: 24px;
  bottom: 64px;
  z-index: 99;
  width: 204px;
  background: rgba(12, 28, 48, 0.88);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(0, 225, 255, 0.28);
  border-radius: 14px;
  padding: 10px 14px 14px 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6), inset 0 0 10px rgba(0, 225, 255, 0.08);
  user-select: none;
  pointer-events: auto;
  cursor: grab;
  will-change: transform;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
  box-sizing: border-box;
}

.fullscreen-teleop-panel.is-dragging {
  cursor: grabbing;
  border-color: rgba(0, 225, 255, 0.55);
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.55), 0 0 16px rgba(0, 225, 255, 0.25);
}

.fullscreen-teleop-panel.is-active {
  border-color: rgba(0, 225, 255, 0.65);
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.6), 0 0 18px rgba(0, 225, 255, 0.28);
}

/* 可拖拽抓手 Header */
.teleop-drag-header {
  width: 100%;
  padding: 2px 0 6px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: grab;
  border-bottom: 1px solid rgba(0, 225, 255, 0.16);
}

.teleop-drag-header:active {
  cursor: grabbing;
}

.drag-handle-dots {
  display: grid;
  grid-template-columns: repeat(3, 4px);
  grid-template-rows: repeat(2, 4px);
  gap: 3px;
}

.drag-handle-dots span {
  width: 3px;
  height: 3px;
  background: rgba(0, 225, 255, 0.6);
  border-radius: 50%;
}

.teleop-header-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #67d5fd;
  letter-spacing: 1px;
}

.teleop-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgba(103, 213, 253, 0.35);
  transition: all 0.2s ease;
}

.teleop-status-dot.active {
  background: #00ff9d;
  box-shadow: 0 0 8px rgba(0, 255, 157, 0.85);
}

/* 速度上限设置区 */
.teleop-speed-section {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: default;
}

.speed-control-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.speed-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: rgba(210, 240, 255, 0.85);
}

.speed-unit {
  color: rgba(103, 213, 253, 0.7);
  font-size: 10px;
}

.speed-stepper {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
}

.stepper-btn {
  width: 30px;
  height: 28px;
  border-radius: 6px;
  background: rgba(16, 42, 67, 0.7);
  border: 1px solid rgba(0, 225, 255, 0.28);
  color: #00e1ff;
  font-size: 15px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.16s ease;
  padding: 0;
}

.stepper-btn:hover:not(:disabled) {
  background: rgba(0, 225, 255, 0.24);
  color: #ffffff;
  border-color: #00e1ff;
  box-shadow: 0 0 8px rgba(0, 225, 255, 0.4);
}

.stepper-btn:active:not(:disabled) {
  transform: scale(0.92);
}

.stepper-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.speed-input {
  flex: 1;
  min-width: 0;
  height: 28px;
  border-radius: 6px;
  background: rgba(7, 20, 36, 0.85);
  border: 1px solid rgba(0, 225, 255, 0.25);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  text-align: center;
  outline: none;
  padding: 0 4px;
  font-variant-numeric: tabular-nums;
  -moz-appearance: textfield;
}

.speed-input:focus {
  border-color: #00e1ff;
  box-shadow: 0 0 6px rgba(0, 225, 255, 0.35);
}

.speed-input::-webkit-inner-spin-button,
.speed-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

/* 分割线 */
.teleop-divider {
  width: 100%;
  height: 1px;
  background: linear-gradient(90deg, transparent 0%, rgba(0, 225, 255, 0.3) 50%, transparent 100%);
}

/* 虚拟摇杆区 */
.teleop-joystick-section {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  cursor: default;
}

.joystick-base {
  position: relative;
  width: 148px;
  height: 148px;
  border-radius: 50%;
  background: radial-gradient(circle at center, rgba(0, 225, 255, 0.12) 0%, rgba(8, 24, 44, 0.9) 70%);
  border: 1.5px solid rgba(0, 225, 255, 0.35);
  box-shadow: inset 0 0 18px rgba(0, 225, 255, 0.14), 0 4px 14px rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.joystick-base.is-pressed {
  border-color: rgba(0, 225, 255, 0.78);
  box-shadow: inset 0 0 22px rgba(0, 225, 255, 0.24), 0 0 16px rgba(0, 225, 255, 0.3);
}

.joystick-crosshair-h {
  position: absolute;
  left: 14px;
  right: 14px;
  height: 1px;
  background: rgba(0, 225, 255, 0.16);
  pointer-events: none;
}

.joystick-crosshair-v {
  position: absolute;
  top: 14px;
  bottom: 14px;
  width: 1px;
  background: rgba(0, 225, 255, 0.16);
  pointer-events: none;
}

.joystick-inner-ring {
  position: absolute;
  width: 78px;
  height: 78px;
  border-radius: 50%;
  border: 1px dashed rgba(0, 225, 255, 0.22);
  pointer-events: none;
}

.joy-dir {
  position: absolute;
  font-size: 10px;
  font-weight: 600;
  color: rgba(160, 220, 245, 0.65);
  display: flex;
  align-items: center;
  gap: 2px;
  pointer-events: none;
  transition: color 0.15s ease, text-shadow 0.15s ease;
}

.joy-dir small {
  font-size: 9px;
  opacity: 0.75;
}

.joy-dir.active {
  color: #00e1ff;
  text-shadow: 0 0 8px rgba(0, 225, 255, 0.85);
}

.joy-up {
  top: 7px;
  left: 50%;
  transform: translateX(-50%);
}

.joy-down {
  bottom: 7px;
  left: 50%;
  transform: translateX(-50%);
}

.joy-left {
  left: 8px;
  top: 50%;
  transform: translateY(-50%);
  flex-direction: column;
  line-height: 1.05;
}

.joy-right {
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  flex-direction: column;
  line-height: 1.05;
}

.joystick-knob {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, rgba(103, 213, 253, 0.95), rgba(0, 140, 200, 0.88));
  border: 2px solid rgba(255, 255, 255, 0.65);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55), 0 0 12px rgba(0, 225, 255, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  transition: transform 0.08s ease-out, box-shadow 0.15s ease;
}

.joystick-knob.is-dragging {
  transition: box-shadow 0.15s ease;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6), 0 0 18px rgba(0, 225, 255, 0.85);
}

.joystick-knob-core {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  box-shadow: 0 0 6px rgba(255, 255, 255, 0.8);
}

/* 实时输出读数 */
.teleop-readout {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-around;
  background: rgba(7, 20, 36, 0.72);
  border: 1px solid rgba(0, 225, 255, 0.2);
  border-radius: 8px;
  padding: 5px 8px;
  box-sizing: border-box;
}

.readout-item {
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.readout-key {
  font-size: 11px;
  font-weight: 700;
  color: rgba(103, 213, 253, 0.78);
}

.readout-val {
  font-size: 12px;
  font-weight: 600;
  color: rgba(220, 240, 255, 0.8);
  font-variant-numeric: tabular-nums;
  min-width: 36px;
  text-align: right;
}

.readout-val.highlight {
  color: #00ff9d;
  text-shadow: 0 0 6px rgba(0, 255, 157, 0.45);
}

.readout-sep {
  width: 1px;
  height: 14px;
  background: rgba(0, 225, 255, 0.22);
}
</style>
