// server.js adds this marker only when a local reverse proxy terminates TLS.
const domain = typeof document === 'undefined'
  ? null
  : document.querySelector<HTMLMetaElement>('meta[name="robot-domain"]')

export const domainMode = domain !== null

export function voiceServerUrl(ticketUrl: string): string {
  if (!domainMode) return ticketUrl
  if (window.location.protocol !== 'https:') {
    throw new Error('请通过 HTTPS 域名访问语音对讲')
  }
  return `wss://${window.location.host}/livekit`
}
