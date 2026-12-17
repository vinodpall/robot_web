import { navigationApi } from '../api/services'

export interface InsOriginCoordinates {
  latitude?: number
  longitude?: number
  altitude?: number
}

const IN_FLIGHT_REQUESTS = new Map<string, Promise<InsOriginCoordinates | null>>()

const normalizeDegree = (val: unknown): number | undefined => {
  if (val === undefined || val === null || val === '') return undefined
  let n = Number(val)
  if (!Number.isFinite(n)) return undefined
  if (Math.abs(n) > 10000) {
    n = Math.abs(n) > 10000000 ? n / 10000000.0 : n / 1000000.0
  }
  return n
}

const normalizeInsOriginCoords = (raw: any): InsOriginCoordinates | null => {
  if (!raw || typeof raw !== 'object') return null
  let lat = normalizeDegree(raw.latitude ?? raw.lat)
  let lng = normalizeDegree(raw.longitude ?? raw.lng ?? raw.lon)
  const alt = raw.altitude !== undefined && raw.altitude !== null && raw.altitude !== '' ? Number(raw.altitude) : undefined

  if (lat === undefined || lng === undefined || lat === 0 || lng === 0) return null

  // 兼容经纬度写反的情况（纬度应在 [-90, 90]，经度应在 [-180, 180]）
  if (Math.abs(lat) > 90 && Math.abs(lng) <= 90 && Math.abs(lat) <= 180) {
    const tmp = lat
    lat = lng
    lng = tmp
  }

  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null

  return {
    latitude: lat,
    longitude: lng,
    altitude: alt !== undefined && Number.isFinite(alt) ? alt : undefined
  }
}

export const getInsOriginCacheKey = (robotId: string) => `cached_ins_origin_${robotId}`

export const getInsOriginFromCache = (robotId: string): InsOriginCoordinates | null => {
  if (!robotId || typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(getInsOriginCacheKey(robotId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return normalizeInsOriginCoords(parsed)
  } catch (err) {
    console.error('[INS Origin] 读取缓存失败:', err)
  }
  return null
}

export const setInsOriginToCache = (robotId: string, coords: InsOriginCoordinates): void => {
  if (!robotId || typeof window === 'undefined') return
  try {
    localStorage.setItem(getInsOriginCacheKey(robotId), JSON.stringify(coords))
  } catch (err) {
    console.error('[INS Origin] 写入缓存失败:', err)
  }
}

export const clearInsOriginCache = (robotId?: string): void => {
  if (typeof window === 'undefined') return
  try {
    if (robotId) {
      localStorage.removeItem(getInsOriginCacheKey(robotId))
      return
    }
    const keysToRemove: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (
        key &&
        (key === 'cached_ins_origin' ||
          key === 'ins_origin_coordinates' ||
          key.startsWith('cached_ins_origin_') ||
          key.startsWith('ins_origin_coordinates_'))
      ) {
        keysToRemove.push(key)
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key))
  } catch (err) {
    console.error('[INS Origin] 清除缓存失败:', err)
  }
}

/**
 * 检查并按需获取 INS 原点：
 * 如果缓存中已有 ins 原点坐标，直接返回缓存，不触发接口；
 * 如果缓存中没有，则调用 /v1/navigation/{robot_id}/ins_origin 获取并写入缓存；
 * 静默执行，不做弹窗提示。
 */
export const checkAndFetchInsOrigin = async (
  robotId: string,
  signal?: AbortSignal
): Promise<InsOriginCoordinates | null> => {
  if (!robotId) return null

  // 1. 检查缓存中是否有 ins 原点坐标
  const cached = getInsOriginFromCache(robotId)
  if (cached) {
    return cached
  }

  // 2. 防止同一个 robotId 重复并发请求：复用在途 Promise，避免并发调用方直接拿到 null
  const existingPromise = IN_FLIGHT_REQUESTS.get(robotId)
  if (existingPromise) {
    return existingPromise
  }

  const fetchPromise = (async (): Promise<InsOriginCoordinates | null> => {
    try {
      const res: any = await navigationApi.getInsOrigin(robotId, { signal })
      const payload = res?.response || res
      const msg = payload?.msg || res?.msg || payload?.data || payload

      console.log('[INS Origin] 接口原始返回:', msg)

      // 返回数据结构: msg: { latitude, longitude, altitude, result (1成功/0失败), error_code, error_msg }
      if (msg && typeof msg === 'object' && (msg.result === undefined || Number(msg.result) === 1)) {
        const coords = normalizeInsOriginCoords(msg)
        if (coords) {
          setInsOriginToCache(robotId, coords)
          return coords
        }
      }
      return null
    } catch (err) {
      // 静默处理，不做弹窗提示
      console.warn('[INS Origin] 获取INS原点坐标失败(静默):', err)
      return null
    } finally {
      IN_FLIGHT_REQUESTS.delete(robotId)
    }
  })()

  IN_FLIGHT_REQUESTS.set(robotId, fetchPromise)
  return fetchPromise
}

/**
 * 解析当前有效原点：
 * 当 INS 开启且循迹开启时，优先使用 INS 原点坐标；
 * 其余情况使用地图的 gnss_origin 原点。
 */
export const resolveEffectiveGnssOrigin = async (
  mapName: string,
  robotId: string,
  options?: {
    isInsRunning?: boolean;
    isTracking?: boolean;
    loadMapGnssOrigin?: (mapName: string) => Promise<{ latitude: number; longitude: number } | null>;
  }
): Promise<{ latitude: number; longitude: number } | null> => {
  const isIns = options?.isInsRunning ?? false

  // 只要处于 INS 模式，无论是否已开始循迹，均优先使用 INS 原点
  if (isIns && robotId) {
    let insOrigin = getInsOriginFromCache(robotId)
    if (!insOrigin) {
      insOrigin = await checkAndFetchInsOrigin(robotId)
    }
    if (
      insOrigin &&
      typeof insOrigin.latitude === 'number' &&
      typeof insOrigin.longitude === 'number' &&
      insOrigin.latitude !== 0 &&
      insOrigin.longitude !== 0
    ) {
      return { latitude: insOrigin.latitude, longitude: insOrigin.longitude }
    }
  }

  if (options?.loadMapGnssOrigin && mapName) {
    return await options.loadMapGnssOrigin(mapName)
  }
  return null
}

