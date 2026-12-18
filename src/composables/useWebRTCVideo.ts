import { ref, onUnmounted, type Ref } from 'vue'

export interface UseWebRTCVideoOptions {
  iceServers?: RTCIceServer[]
  autoReconnect?: boolean
  maxReconnectAttempts?: number
  reconnectDelayMs?: number
  onConnected?: () => void
  onDisconnected?: () => void
  onError?: (error: any) => void
}

/**
 * 判断是否需要将 WebRTC 流地址中的固定主机名动态替换为当前浏览器访问的 hostname
 * 场景：工控机有多块网卡/多个 IP（如 A 和 B），后端返回的 stream_url 是固定 IP，
 * 当前端通过 IP A 或 IP B 访问 Web 时，自动切换为当前访问的 IP（本地开发 localhost/127.0.0.1 除外）
 */
export function getDynamicBrowserHost(): string | null {
  if (typeof window === 'undefined' || !window.location?.hostname) return null
  const currentHost = window.location.hostname.trim()
  if (!currentHost || currentHost === 'localhost' || currentHost === '127.0.0.1' || currentHost === '::1') {
    return null
  }
  return currentHost
}

/**
 * 动态替换 webrtc:// 流地址中的主机名为当前访问 Web 的 IP
 */
export function resolveDynamicWebRtcUrl(webrtcUrl: string): string {
  if (!webrtcUrl) return webrtcUrl
  const dynamicHost = getDynamicBrowserHost()
  if (!dynamicHost) return webrtcUrl

  return webrtcUrl.replace(/^(webrtc:\/\/)([^/:]+)(:\d+)?(\/.*)?$/i, (_match, prefix, _host, port = '', path = '') => {
    return `${prefix}${dynamicHost}${port}${path}`
  })
}

/**
 * 动态替换 SRS 返回的 Answer SDP 中的 candidate IP 为当前访问 Web 的 IP
 * 解决 SRS candidate 配置为固定内网 IP 时，跨网段或多网卡 IP 访问无法建立 UDP 媒体连接的问题
 */
export function rewriteSdpCandidateIp(sdp: string, originalWebrtcUrl?: string): string {
  if (!sdp) return sdp
  const dynamicHost = getDynamicBrowserHost()
  // IP 访问沿用原逻辑。域名访问时保留 SRS 返回的媒体地址。
  if (!dynamicHost || !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(dynamicHost)) return sdp

  // 提取原始 webrtcUrl 中的 host（如果存在）
  let originalHost = ''
  if (originalWebrtcUrl) {
    const m = originalWebrtcUrl.match(/^webrtc:\/\/([^/:]+)/i)
    if (m && m[1]) originalHost = m[1]
  }

  // 替换 SDP 中的 a=candidate 行里的 IPv4 地址，以及 c=IN IP4 行
  return sdp
    .replace(/(a=candidate:\S+\s+\d+\s+\S+\s+\d+\s+)(\d{1,3}(?:\.\d{1,3}){3})(\s+\d+\s+typ\s+host\b)/gi, (_m, p1, ip, p3) => {
      if (!originalHost || ip === originalHost || ip !== '127.0.0.1') {
        return `${p1}${dynamicHost}${p3}`
      }
      return _m
    })
    .replace(/(c=IN\s+IP4\s+)(\d{1,3}(?:\.\d{1,3}){3})\b/gi, (_m, p1, ip) => {
      if (ip !== '0.0.0.0' && ip !== '127.0.0.1') {
        return `${p1}${dynamicHost}`
      }
      return _m
    })
}

/**
 * 将 webrtc:// 流地址转换为本地/反向代理能够处理的 HTTP API 地址
 * 统一走 /rtc-proxy/{hostname}/rtc/v1/play/
 */
export function buildWebRtcApiUrl(webrtcUrl: string): string {
  const resolvedUrl = resolveDynamicWebRtcUrl(webrtcUrl)
  const hostPort = resolvedUrl.replace(/^webrtc:\/\//i, '').split('/')[0]
  const [hostname, port] = hostPort.split(':')
  // Nginx / 代理默认转发到 1985，因此 1985 与 8000/18000 一样不拼端口，避免 Nginx 拼出 :1985:1985 报 500
  if (port && port !== '8000' && port !== '18000' && port !== '1985') {
    return `/rtc-proxy/${hostname}:${port}`
  }
  return `/rtc-proxy/${hostname}`
}

/**
 * 统一 WebRTC 视频流播放 Composable
 * 封装 RTCPeerConnection 状态机、SDP 握手、自动重连与组件卸载自动清理
 */
export function useWebRTCVideo(options: UseWebRTCVideoOptions = {}) {
  const {
    iceServers = [{ urls: 'stun:stun.l.google.com:19302' }],
    autoReconnect = true,
    maxReconnectAttempts = 10,
    reconnectDelayMs = 2000
  } = options

  const isPlaying = ref(false)
  const isLoading = ref(false)
  const isReconnecting = ref(false)
  const hasVideoFrame = ref(false)
  const streamUrl = ref('')

  let pc: RTCPeerConnection | null = null
  let currentSessionId = 0
  let reconnectCount = 0
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let targetVideoEl: HTMLVideoElement | null = null

  const clearReconnectTimer = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  const stopPlayback = () => {
    currentSessionId++
    clearReconnectTimer()

    if (pc) {
      try {
        pc.close()
      } catch (_) { }
      pc = null
    }

    if (targetVideoEl) {
      targetVideoEl.srcObject = null
    }

    isPlaying.value = false
    isLoading.value = false
    isReconnecting.value = false
    hasVideoFrame.value = false
  }

  const scheduleReconnect = () => {
    if (!autoReconnect || !streamUrl.value || !targetVideoEl) return
    if (reconnectCount >= maxReconnectAttempts) {
      console.warn('[WebRTC] 达到最大重连次数，停止自动重连')
      isReconnecting.value = false
      return
    }

    clearReconnectTimer()
    isReconnecting.value = true
    reconnectCount++
    const delay = Math.min(reconnectDelayMs * Math.pow(1.5, reconnectCount - 1), 10000)

    reconnectTimer = setTimeout(() => {
      if (streamUrl.value && targetVideoEl) {
        startPlayback(streamUrl.value, targetVideoEl).catch(err => {
          console.error('[WebRTC] 自动重连失败:', err)
        })
      }
    }, delay)
  }

  const startPlayback = async (
    url: string,
    videoEl: HTMLVideoElement | Ref<HTMLVideoElement | null | undefined>
  ) => {
    if (!url) return

    const el = (videoEl && typeof videoEl === 'object' && 'value' in videoEl)
      ? (videoEl as Ref<HTMLVideoElement | null | undefined>).value
      : (videoEl as HTMLVideoElement | null)

    if (!el) {
      console.error('[WebRTC] 目标 video 元素未就绪')
      return
    }

    targetVideoEl = el
    streamUrl.value = url
    currentSessionId++
    const sessionId = currentSessionId

    clearReconnectTimer()

    if (pc) {
      try {
        pc.close()
      } catch (_) { }
      pc = null
    }

    isLoading.value = true

    try {
      const currentPc = new RTCPeerConnection({ iceServers })
      pc = currentPc

      currentPc.ontrack = (e) => {
        if (pc !== currentPc || sessionId !== currentSessionId) return
        if (targetVideoEl && e.streams && e.streams[0]) {
          const vEl = targetVideoEl
          vEl.srcObject = e.streams[0]
          hasVideoFrame.value = true
          isLoading.value = false
          isReconnecting.value = false

          vEl.play().then(() => {
            isPlaying.value = true
            reconnectCount = 0
            options.onConnected?.()
          }).catch(err => {
            if (err?.name === 'AbortError' || /interrupted/i.test(err?.message)) return
            console.error('[WebRTC] 视频播放失败:', err)
            scheduleReconnect()
          })
        }
      }

      currentPc.oniceconnectionstatechange = () => {
        if (pc !== currentPc || sessionId !== currentSessionId) return
        const state = currentPc.iceConnectionState
        if (state === 'connected') {
          isPlaying.value = true
          isLoading.value = false
          isReconnecting.value = false
          reconnectCount = 0
          clearReconnectTimer()
          options.onConnected?.()
        } else if (state === 'disconnected' || state === 'failed') {
          isPlaying.value = false
          options.onDisconnected?.()
          scheduleReconnect()
        }
      }

      const offer = await currentPc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true
      })

      if (pc !== currentPc || sessionId !== currentSessionId) {
        currentPc.close()
        return
      }

      await currentPc.setLocalDescription(offer)

      const resolvedStreamUrl = resolveDynamicWebRtcUrl(url)
      const apiUrl = buildWebRtcApiUrl(resolvedStreamUrl)
      const response = await fetch(`${apiUrl}/rtc/v1/play/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sdp: offer.sdp, streamurl: resolvedStreamUrl })
      })

      if (!response.ok) {
        throw new Error(`SRS HTTP 响应错误: ${response.status}`)
      }

      const data = await response.json()
      if (data.code !== 0 || !data.sdp) {
        throw new Error(`SRS 握手失败: ${data.msg || data.code || '未知错误'}`)
      }

      if (pc !== currentPc || sessionId !== currentSessionId) {
        currentPc.close()
        return
      }

      await currentPc.setRemoteDescription({
        type: 'answer',
        sdp: rewriteSdpCandidateIp(data.sdp, url)
      })

    } catch (err: any) {
      if (sessionId !== currentSessionId) return
      console.error('[WebRTC] 播放初始化异常:', err)
      isLoading.value = false
      isPlaying.value = false
      options.onError?.(err)
      if (pc) {
        try {
          pc.close()
        } catch (_) { }
        pc = null
      }
      scheduleReconnect()
    }
  }

  onUnmounted(() => {
    stopPlayback()
  })

  return {
    isPlaying,
    isLoading,
    isReconnecting,
    hasVideoFrame,
    streamUrl,
    startPlayback,
    stopPlayback,
    buildWebRtcApiUrl,
    resolveDynamicWebRtcUrl,
    rewriteSdpCandidateIp
  }
}
