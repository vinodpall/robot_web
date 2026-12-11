import apolloImg from '@/assets/source_data/Apollo.png'
import puduD5WImg from '@/assets/source_data/PUDU D5-W.png'
import dogImg from '@/assets/source_data/dog.png'
import carImg from '@/assets/source_data/car.png'
import { API_DOMAIN } from '@/api/config'

export const MAX_ROBOT_AVATAR_BYTES = 2 * 1024 * 1024 // 2MB

/**
 * 拼接机器人头像完整 URL（avatar_url 为空时返回 null，不触发头像请求）
 */
export function buildRobotAvatarUrl(avatarUrl?: string | null): string | null {
  const raw = typeof avatarUrl === 'string' ? avatarUrl.trim() : ''
  if (!raw) return null

  const base = /^https?:\/\//i.test(raw)
    ? raw
    : `${API_DOMAIN.replace(/\/+$/, '')}${raw.startsWith('/') ? raw : `/${raw}`}`

  const token = typeof localStorage !== 'undefined' ? (localStorage.getItem('token') || '').trim() : ''
  if (!token) return base

  const sep = base.includes('?') ? '&' : '?'
  return `${base}${sep}token=${encodeURIComponent(token)}`
}

/**
 * 上传前将图片居中裁成正方形并压缩到几百 KB 以内（保留 GIF 动图原文件）
 */
export async function prepareRobotAvatarFile(file: File): Promise<File> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  const allowedExts = ['png', 'jpg', 'jpeg', 'webp', 'gif']

  if (file.size === 0) {
    throw new Error('图片文件为空')
  }
  if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
    throw new Error('仅支持 png / jpg / webp / gif 格式图片')
  }

  // GIF 动图不做 canvas 重绘，直接校验大小
  if (file.type === 'image/gif' || ext === 'gif') {
    if (file.size > MAX_ROBOT_AVATAR_BYTES) {
      throw new Error('GIF 图片不能超过 2MB')
    }
    return file
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('无法解析该图片文件'))
      image.src = objectUrl
    })

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height)
    const sx = Math.floor(((img.naturalWidth || img.width) - side) / 2)
    const sy = Math.floor(((img.naturalHeight || img.height) - side) / 2)
    const targetSize = Math.min(512, Math.max(1, side))

    const canvas = document.createElement('canvas')
    canvas.width = targetSize
    canvas.height = targetSize
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      if (file.size > MAX_ROBOT_AVATAR_BYTES) {
        throw new Error('图片不能超过 2MB')
      }
      return file
    }

    ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize)

    const outputMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg'
    const outputExt = outputMime === 'image/webp' ? 'webp' : 'jpg'
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar'

    const toBlob = (mime: string, quality: number) =>
      new Promise<Blob | null>(resolve => canvas.toBlob(resolve, mime, quality))

    let blob = await toBlob(outputMime, 0.85)
    if (!blob) {
      blob = await toBlob('image/jpeg', 0.85)
    }
    if (blob && blob.size > 500 * 1024) {
      const smaller = await toBlob(blob.type || 'image/jpeg', 0.7)
      if (smaller) blob = smaller
    }
    if (!blob) {
      if (file.size > MAX_ROBOT_AVATAR_BYTES) {
        throw new Error('图片不能超过 2MB')
      }
      return file
    }
    if (blob.size > MAX_ROBOT_AVATAR_BYTES) {
      throw new Error('压缩后图片仍超过 2MB，请选择更小的图片')
    }

    return new File([blob], `${baseName}.${outputExt}`, { type: blob.type || outputMime })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

/**
 * 校验机器人 ID 或 名称 是否匹配已知特定型号图标（如 Apollo, PUDU D5 等）
 */
function getSpecificModelImageByRobotId(robotId?: string | null, robotName?: string | null): string | null {
  const text = `${robotId || ''} ${robotName || ''}`.toLowerCase().trim()
  if (!text) return null

  // 包含 apollo 或 阿波罗，切换到 Apollo 图标
  if (text.includes('apollo') || text.includes('阿波罗')) {
    return apolloImg
  }

  // 包含 pudu 或 普渡，切换到 PUDU 图标
  if (text.includes('pudu') || text.includes('普渡')) {
    return puduD5WImg
  }

  return null
}

/**
 * 判断是否为车类底盘（包含四轮底盘 four_wheel、八轮车 eight_wheel 等）
 */
export function isVehicleType(robotType?: string | null, robotId?: string | null, robotName?: string | null): boolean {
  if (robotType) {
    const lowerType = robotType.toLowerCase().trim()
    if (
      lowerType === 'four_wheel' ||
      lowerType === 'four-wheel' ||
      lowerType === 'fourwheel' ||
      lowerType === '4wheel' ||
      lowerType === '4_wheel' ||
      lowerType === 'eight_wheel' ||
      lowerType === 'eight-wheel' ||
      lowerType === 'eightwheel' ||
      lowerType === '8wheel' ||
      lowerType === '8_wheel' ||
      lowerType === 'tracked' ||
      lowerType === 'track' ||
      lowerType === 'car' ||
      lowerType === 'vehicle' ||
      lowerType === 'ugv' ||
      lowerType === 'chassis' ||
      lowerType.includes('wheel') ||
      lowerType.includes('car') ||
      lowerType.includes('vehicle') ||
      lowerType.includes('ugv') ||
      lowerType.includes('chassis') ||
      lowerType.includes('tracked')
    ) {
      return true
    }
  }

  const idAndName = `${robotId || ''} ${robotName || ''}`.toLowerCase().trim()
  if (idAndName) {
    if (
      idAndName.includes('eight_wheel') ||
      idAndName.includes('eight-wheel') ||
      idAndName.includes('eightwheel') ||
      idAndName.includes('8wheel') ||
      idAndName.includes('8_wheel') ||
      idAndName.includes('four_wheel') ||
      idAndName.includes('four-wheel') ||
      idAndName.includes('fourwheel') ||
      idAndName.includes('4wheel') ||
      idAndName.includes('4_wheel') ||
      idAndName.includes('四轮') ||
      idAndName.includes('八轮') ||
      idAndName.includes('履带') ||
      idAndName.includes('底盘') ||
      idAndName.includes('无人车') ||
      idAndName.includes('巡逻车') ||
      idAndName.includes('巡检车') ||
      idAndName.includes('car') ||
      idAndName.includes('vehicle') ||
      idAndName.includes('ugv') ||
      idAndName.includes('wheel') ||
      idAndName.includes('chassis') ||
      idAndName.includes('tracked')
    ) {
      return true
    }
  }

  return false
}

/**
 * 根据 机器人ID 与 名称 获取对应的机器狗/机器人图片
 * 规则：
 * 1. 如果 id 或 名称 中包含 apollo（忽略大小写），使用 Apollo.png
 * 2. 如果包含 pudu d5-w 或 pudu d5（忽略大小写），使用 PUDU D5-W.png
 * 3. 默认使用 dog.png
 */
export function getDogImageByRobotId(robotId?: string | null, robotName?: string | null): string {
  const specificImg = getSpecificModelImageByRobotId(robotId, robotName)
  if (specificImg) {
    return specificImg
  }
  return dogImg
}

/**
 * 获取机器人展示图片（优先使用已上传的 avatar_url，为空时按四轮底盘、八轮车与机器狗型号适配）
 * @param robotType 机器人类型
 * @param robotId 机器人 ID
 * @param robotName 机器人展示名称（可选）
 * @param avatarUrl 机器人头像 URL（可选）
 */
export function getRobotImage(
  robotType?: string | null,
  robotId?: string | null,
  robotName?: string | null,
  avatarUrl?: string | null
): string {
  // 0. 已上传头像时优先显示头像
  const resolvedAvatar = buildRobotAvatarUrl(avatarUrl)
  if (resolvedAvatar) {
    return resolvedAvatar
  }

  // 1. 优先检测 robotId 与 robotName 是否匹配已知特定型号（Apollo、PUDU D5 等）
  const specificImg = getSpecificModelImageByRobotId(robotId, robotName)
  if (specificImg) {
    return specificImg
  }

  // 2. 判断是否为车类底盘（四轮底盘 / 八轮车等）
  if (isVehicleType(robotType, robotId, robotName)) {
    return carImg
  }

  // 3. 默认机器狗图片
  return dogImg
}

/**
 * 获取机器人型号 CSS 类名（用于各图标的视觉比例微调与居中校正）
 * @param robotType 机器人类型
 * @param robotId 机器人 ID
 * @param robotName 机器人展示名称（可选）
 */
export function getRobotModelClass(robotType?: string | null, robotId?: string | null, robotName?: string | null): string {
  const idAndName = `${robotId || ''} ${robotName || ''}`.toLowerCase()
  if (idAndName) {
    if (idAndName.includes('apollo') || idAndName.includes('阿波罗')) {
      return 'is-apollo'
    }
    if (idAndName.includes('pudu') || idAndName.includes('普渡')) {
      return 'is-pudu-d5'
    }
  }

  if (isVehicleType(robotType, robotId, robotName)) {
    return 'is-car'
  }

  return 'is-dog'
}

export { dogImg, carImg, apolloImg, puduD5WImg }
