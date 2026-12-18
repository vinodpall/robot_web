import { ref, computed } from 'vue'
import { domainMode, voiceServerUrl } from '../config/deployment'
import {
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication
} from 'livekit-client'
import { voiceApi, type VoiceMediaState, type VoiceTicketResponse } from '../api/services'

export type VoiceIntercomPhase = 'idle' | 'connecting' | 'active' | 'reconnecting'

export interface UseVoiceIntercomOptions {
  onError?: (message: string) => void
  onInfo?: (message: string) => void
  onCertTrustRequired?: (trustUrl: string) => void
}

const VOICE_ERROR_MESSAGES: Record<string, string> = {
  VOICE_DISABLED: '平台未启用语音对讲功能',
  VOICE_STORE_UNAVAILABLE: '语音对讲会话服务暂不可用，请稍后重试',
  VOICE_FORBIDDEN: '无权限或当前页面不是会话持有人',
  ROBOT_NOT_FOUND: '未找到目标机器人',
  INVALID_VOICE_REQUEST: '语音对讲请求参数无效',
  DEVICE_OFFLINE: '车端语音服务离线',
  DEVICE_UNENROLLED: '车端尚未完成语音设备配对',
  DEVICE_REVOKED: '车端语音设备凭证已撤销',
  DEVICE_REPLACED: '车端语音设备已被替换',
  DEVICE_RESTARTED: '车端语音服务已重启，通话已结束',
  AUDIO_UNAVAILABLE: '车端音频设备不可用',
  AUDIO_DEVICE_BUSY: '车端音频设备正被占用',
  AUDIO_MUTED: '车端音频处于静音状态',
  VOICE_BUSY: '当前车辆正在语音对讲中，请稍后再试',
  SESSION_BUSY: '当前车辆正在语音对讲中，请稍后再试',
  SESSION_ENDED: '语音对讲会话已结束',
  HANGUP: '对方已挂断语音对讲',
  BROWSER_TIMEOUT: '浏览器心跳超时，语音对讲已断开',
  MEDIA_TIMEOUT: '语音媒体建连超时，请检查网络或车端语音状态',
  MEDIA_FAILED: '语音媒体连接失败'
}

const generateVoiceId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const randomPart = () => Math.random().toString(36).slice(2, 10)
  return `vc_${Date.now().toString(36)}_${randomPart()}_${randomPart()}`
}

const extractVoiceErrorCode = (error: any): string => {
  if (!error) return ''
  const detail = error?.detail ?? error?.message ?? ''
  if (typeof detail === 'string') return detail.trim()
  return ''
}

const formatVoiceError = (error: any, fallback = '语音对讲操作失败'): string => {
  const code = extractVoiceErrorCode(error)
  if (code && VOICE_ERROR_MESSAGES[code]) {
    return VOICE_ERROR_MESSAGES[code]
  }
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return '麦克风权限被拒绝，请在浏览器地址栏允许麦克风访问'
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return '未检测到可用的麦克风设备'
  }
  if (error?.name === 'NotReadableError') {
    return '麦克风被其他程序占用，无法启动语音对讲'
  }
  if (error?.status === 409) {
    return '当前车辆正在语音对讲中，请稍后再试'
  }
  if (error?.status === 401) {
    return '登录凭证无效或已过期，请重新登录'
  }
  if (code) {
    return code
  }
  return fallback
}

const toHttpsTrustUrl = (serverUrl: string): string => {
  const trimmed = String(serverUrl || '').trim()
  if (!trimmed) return ''
  try {
    const normalized = trimmed.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:')
    const parsed = new URL(normalized)
    if (parsed.protocol !== 'https:') return ''
    return `${parsed.origin}${parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '/'}`
  } catch {
    return ''
  }
}

const isLikelyTlsOrSignalConnectError = (error: any): boolean => {
  const msg = String(error?.message || error || '').toLowerCase()
  return (
    msg.includes('failed to fetch') ||
    msg.includes('could not establish signal connection') ||
    msg.includes('signal') ||
    msg.includes('network') ||
    msg.includes('cert') ||
    msg.includes('ssl') ||
    msg.includes('websocket')
  )
}
// 每个标签页固定生成唯一 client_id（符合 ^[a-zA-Z0-9_-]+$，长度 12~80）
const TAB_CLIENT_ID = generateVoiceId()

export function useVoiceIntercom(options: UseVoiceIntercomOptions = {}) {
  const phase = ref<VoiceIntercomPhase>('idle')
  const isMuted = ref(false)
  const activeRobotId = ref<string>('')
  const sessionId = ref<string>('')
  const lastError = ref<string>('')

  const isConnecting = computed(() => phase.value === 'connecting' || phase.value === 'reconnecting')
  const isActive = computed(() => phase.value === 'active')
  const isOpen = computed(() => phase.value !== 'idle')

  let room: Room | null = null
  let peerIdentity = ''
  let localPublished = false
  let remoteAudioReady = false
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null
  let connectTimeoutTimer: ReturnType<typeof setTimeout> | null = null
  let isManualClosing = false
  let isStopping = false
  let isReconnectingWithToken = false
  let attachedAudioElements: HTMLMediaElement[] = []

  const notifyError = (msg: string) => {
    lastError.value = msg
    options.onError?.(msg)
  }

  const notifyInfo = (msg: string) => {
    options.onInfo?.(msg)
  }

  const getCurrentMediaState = (): VoiceMediaState => {
    if (phase.value === 'reconnecting') return 'reconnecting'
    if (localPublished && remoteAudioReady) return 'ready'
    return 'connecting'
  }

  const clearTimers = () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
    if (connectTimeoutTimer) {
      clearTimeout(connectTimeoutTimer)
      connectTimeoutTimer = null
    }
  }

  const clearAttachedAudios = () => {
    attachedAudioElements.forEach((el) => {
      try {
        el.pause()
        el.srcObject = null
        el.remove()
      } catch {
        // ignore cleanup error
      }
    })
    attachedAudioElements = []
  }

  const cleanupRoomOnly = async () => {
    const currentRoom = room
    room = null
    localPublished = false
    remoteAudioReady = false
    clearAttachedAudios()

    if (currentRoom) {
      try {
        currentRoom.removeAllListeners()
        await currentRoom.localParticipant.setMicrophoneEnabled(false)
      } catch {
        // ignore mic release error during cleanup
      }
      try {
        await currentRoom.disconnect()
      } catch {
        // ignore disconnect error
      }
    }
  }

  const resetLocalState = () => {
    clearTimers()
    peerIdentity = ''
    sessionId.value = ''
    activeRobotId.value = ''
    isMuted.value = false
    phase.value = 'idle'
    isReconnectingWithToken = false
  }

  const sendHeartbeat = async () => {
    const rid = activeRobotId.value
    const sid = sessionId.value
    if (!rid || !sid || isManualClosing || phase.value === 'idle') return

    try {
      const res = await voiceApi.heartbeat(rid, sid, {
        client_id: TAB_CLIENT_ID,
        media_state: getCurrentMediaState(),
        muted: isMuted.value
      })

      if (sid !== sessionId.value || isManualClosing) return

      if (res.state === 'active') {
        if (connectTimeoutTimer) {
          clearTimeout(connectTimeoutTimer)
          connectTimeoutTimer = null
        }
        if (phase.value !== 'active') {
          phase.value = 'active'
          notifyInfo('语音对讲已接通')
        }
      } else if (res.state === 'reconnecting' && phase.value === 'active') {
        phase.value = 'reconnecting'
      }
    } catch (error: any) {
      if (sid !== sessionId.value || isManualClosing) return
      if (error?.status === 410) {
        const msg = formatVoiceError(error, '语音对讲会话已结束')
        await cleanupRoomOnly()
        resetLocalState()
        notifyError(msg)
      }
    }
  }

  const startHeartbeatLoop = (intervalSeconds: number) => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
    const intervalMs = Math.max(2, Number(intervalSeconds) || 5) * 1000
    void sendHeartbeat()
    heartbeatTimer = setInterval(() => {
      void sendHeartbeat()
    }, intervalMs)
  }

  const subscribePeerAudioPublication = (
    publication: RemoteTrackPublication,
    participant: RemoteParticipant
  ) => {
    if (!peerIdentity || participant.identity !== peerIdentity) return
    if (publication.kind !== Track.Kind.Audio) return
    if (!publication.isSubscribed) {
      publication.setSubscribed(true)
    }
  }

  const attachRemoteAudioTrack = async (
    track: RemoteTrack,
    participant: RemoteParticipant,
    currentRoom: Room
  ) => {
    if (!peerIdentity || participant.identity !== peerIdentity) return
    if (track.kind !== Track.Kind.Audio) return

    clearAttachedAudios()
    const audioEl = track.attach()
    audioEl.style.display = 'none'
    audioEl.autoplay = true
    document.body.appendChild(audioEl)
    attachedAudioElements.push(audioEl)

    try {
      await audioEl.play()
    } catch {
      try {
        await currentRoom.startAudio()
        await audioEl.play()
      } catch {
        // 浏览器音频播放策略拦截，等待后续用户交互
      }
    }

    remoteAudioReady = true
    if (localPublished) {
      void sendHeartbeat()
    }
  }

  const connectLiveKit = async (ticket: VoiceTicketResponse) => {
    await cleanupRoomOnly()

    const lkRoom = new Room({
      adaptiveStream: false,
      dynacast: false,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    })
    room = lkRoom

    lkRoom.on(RoomEvent.TrackPublished, (publication, participant) => {
      subscribePeerAudioPublication(publication, participant)
    })

    lkRoom.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
      if (room !== lkRoom) return
      void attachRemoteAudioTrack(track, participant, lkRoom)
    })

    lkRoom.on(RoomEvent.TrackUnsubscribed, (track, _publication, participant) => {
      if (participant.identity !== peerIdentity || track.kind !== Track.Kind.Audio) return
      try {
        track.detach().forEach((el) => el.remove())
      } catch {
        // ignore
      }
      clearAttachedAudios()
      remoteAudioReady = false
    })

    lkRoom.on(RoomEvent.Reconnecting, () => {
      if (room !== lkRoom || isManualClosing) return
      phase.value = 'reconnecting'
      void sendHeartbeat()
    })

    lkRoom.on(RoomEvent.Reconnected, () => {
      if (room !== lkRoom || isManualClosing) return
      phase.value = localPublished && remoteAudioReady ? 'active' : 'connecting'
      void sendHeartbeat()
    })

    lkRoom.on(RoomEvent.Disconnected, () => {
      if (room !== lkRoom || isManualClosing || !sessionId.value || !activeRobotId.value) return
      void handleUnexpectedDisconnect()
    })

    // 严禁打印 ticket.token
    await lkRoom.connect(voiceServerUrl(ticket.server_url), ticket.token, {
      autoSubscribe: false
    })

    if (isManualClosing || room !== lkRoom) {
      await cleanupRoomOnly()
      return
    }

    // 订阅房间内已存在的目标车端音频轨
    lkRoom.remoteParticipants.forEach((participant) => {
      participant.trackPublications.forEach((pub) => {
        subscribePeerAudioPublication(pub, participant)
      })
    })

    // 开启并发布本地麦克风
    await lkRoom.localParticipant.setMicrophoneEnabled(true)
    localPublished = true
    isMuted.value = false

    // 若对端音轨已提前就绪，立刻触发一次 ready 心跳
    if (remoteAudioReady) {
      void sendHeartbeat()
    }
  }

  const handleUnexpectedDisconnect = async () => {
    if (isReconnectingWithToken || isManualClosing) return
    const rid = activeRobotId.value
    const sid = sessionId.value
    if (!rid || !sid) return

    isReconnectingWithToken = true
    phase.value = 'reconnecting'
    void sendHeartbeat()

    try {
      const refreshed = await voiceApi.refreshToken(rid, sid, { client_id: TAB_CLIENT_ID })
      if (isManualClosing || sid !== sessionId.value) return
      peerIdentity = refreshed.peer_identity
      await connectLiveKit(refreshed)
    } catch (error: any) {
      if (isManualClosing) return
      const msg = formatVoiceError(error, '语音对讲连接已断开')
      if (error?.status === 410) {
        await cleanupRoomOnly()
        resetLocalState()
      } else {
        await stop({ silent: true })
      }
      notifyError(msg)
    } finally {
      isReconnectingWithToken = false
    }
  }

  const start = async (robotId: string): Promise<boolean> => {
    const rid = String(robotId || '').trim()
    if (!rid) {
      notifyError('请先选择机器人')
      return false
    }
    if (phase.value !== 'idle') {
      return false
    }

    // 检查浏览器麦克风安全上下文
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      notifyError('当前环境不支持麦克风采集（请使用 HTTPS 或 localhost 访问）')
      return false
    }

    isManualClosing = false
    lastError.value = ''
    phase.value = 'connecting'
    activeRobotId.value = rid

    try {
      // 1. 先查询车端对讲状态
      const status = await voiceApi.getStatus(rid)
      if (isManualClosing) return false

      if (!status.enabled) {
        throw { detail: status.reason || 'VOICE_DISABLED' }
      }
      if (!status.can_talk) {
        const reasonCode = status.reason || (!status.device_online ? 'DEVICE_OFFLINE' : !status.audio_ready ? 'AUDIO_UNAVAILABLE' : 'VOICE_BUSY')
        throw { detail: reasonCode }
      }

      // 2. 创建对讲会话，签发 LiveKit Ticket
      const requestId = generateVoiceId()
      const ticket = await voiceApi.startSession(rid, {
        client_id: TAB_CLIENT_ID,
        request_id: requestId
      })

      if (isManualClosing) {
        void voiceApi.stopSession(rid, ticket.session_id, TAB_CLIENT_ID).catch(() => {})
        return false
      }

      sessionId.value = ticket.session_id
      peerIdentity = ticket.peer_identity

      // 3. 建会话成功后立即启动心跳与建连超时监控
      startHeartbeatLoop(ticket.heartbeat_seconds)
      const timeoutMs = Math.max(5, Number(ticket.connect_timeout_seconds) || 15) * 1000
      connectTimeoutTimer = setTimeout(() => {
        if (phase.value === 'connecting' && !isManualClosing) {
          void stop({ silent: true })
          notifyError('语音对讲建连超时，请检查车端语音状态或网络')
        }
      }, timeoutMs)

      // 4. 连接 LiveKit 房间、发布麦克风并订阅车端音轨
      try {
        await connectLiveKit(ticket)
      } catch (lkError: any) {
        const trustUrl = domainMode ? '' : toHttpsTrustUrl(ticket.server_url)
        if (trustUrl && isLikelyTlsOrSignalConnectError(lkError) && options.onCertTrustRequired) {
          await stop({ silent: true })
          options.onCertTrustRequired(trustUrl)
          return false
        }
        throw lkError
      }
      return true
    } catch (error: any) {
      const msg = formatVoiceError(error, '开启语音对讲失败')
      await stop({ silent: true })
      notifyError(msg)
      return false
    }
  }

  const stop = async (stopOptions: { keepalive?: boolean; silent?: boolean } = {}) => {
    if (isStopping && !stopOptions.keepalive) return
    isStopping = true
    isManualClosing = true

    const rid = activeRobotId.value
    const sid = sessionId.value
    const wasOpen = phase.value !== 'idle'

    clearTimers()
    await cleanupRoomOnly()
    resetLocalState()

    if (rid && sid) {
      try {
        await voiceApi.stopSession(rid, sid, TAB_CLIENT_ID, { keepalive: stopOptions.keepalive })
      } catch {
        // 挂断接口幂等，忽略网络异常
      }
    }

    isStopping = false
    if (wasOpen && !stopOptions.silent) {
      notifyInfo('语音对讲已关闭')
    }
  }

  const toggle = async (robotId: string) => {
    if (phase.value === 'idle') {
      await start(robotId)
    } else {
      await stop()
    }
  }

  const stopOnPageUnload = () => {
    const rid = activeRobotId.value
    const sid = sessionId.value
    if (!rid || !sid) return
    isManualClosing = true
    clearTimers()
    void voiceApi.stopSession(rid, sid, TAB_CLIENT_ID, { keepalive: true }).catch(() => {})
  }

  return {
    phase,
    isMuted,
    isConnecting,
    isActive,
    isOpen,
    activeRobotId,
    sessionId,
    lastError,
    start,
    stop,
    toggle,
    stopOnPageUnload
  }
}
