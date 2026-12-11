import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { Device, Robot } from '../types'
import { isVehicleType } from '../utils/robotImage'

export const useDeviceStore = defineStore('device', () => {
  const devices = ref<Device[]>([])
  const selectedDockSn = ref<string>(localStorage.getItem('selected_dock_sn') || '')
  const robots = ref<Robot[]>([])
  const selectedRobotId = ref<string>(localStorage.getItem('selected_robot_id') || '')

  // 计算属性：机场列表
  const docks = computed(() => {
    return devices.value.filter(device => device.device_type_info?.device_type === 3)
  })

  // 计算属性：无人机列表
  const drones = computed(() => {
    return devices.value.filter(device => device.child_sn === '')
  })

  // 计算属性：选中的机场
  const selectedDock = computed(() => {
    return devices.value.find(device => device.device_sn === selectedDockSn.value)
  })

  // 计算属性：选中的机器人
  const selectedRobot = computed(() => {
    return robots.value.find(robot => String(robot.robot_id) === String(selectedRobotId.value))
  })

  // 计算属性：当前选中机器人是否为车类/底盘设备
  const isVehicle = computed(() => {
    const robot = selectedRobot.value
    const type = robot?.robot_type || localStorage.getItem('selected_vehicle_type') || ''
    const id = robot?.robot_id || selectedRobotId.value || localStorage.getItem('selected_robot_id') || ''
    return isVehicleType(type, id, robot?.name)
  })

  // 计算属性：当前选中的车辆类型 ('four_wheel' | 'dog')
  const selectedVehicleType = computed(() => {
    return isVehicle.value ? 'four_wheel' : (selectedRobot.value?.robot_type || 'dog')
  })

  // 设置设备列表
  const setDevices = (deviceList: Device[]) => {
    devices.value = deviceList
  }

  // 设置机器人列表
  const setRobots = (robotList: Robot[]) => {
    robots.value = robotList
    // 更新缓存中的选中机器人信息
    if (selectedRobotId.value) {
      const robot = robotList.find(r => String(r.robot_id) === String(selectedRobotId.value))
      if (robot) {
        localStorage.setItem('selected_robot_info', JSON.stringify(robot))
        const vehicle = isVehicleType(robot.robot_type, robot.robot_id, robot.name)
        localStorage.setItem('selected_vehicle_type', vehicle ? 'four_wheel' : (robot.robot_type || 'dog'))
      }
    }
  }

  // 设置选中的机场
  const setSelectedDock = (dockSn: string) => {
    selectedDockSn.value = dockSn
    localStorage.setItem('selected_dock_sn', dockSn)
  }

  // 设置选中的机器人
  const setSelectedRobot = (robotId: string) => {
    selectedRobotId.value = robotId
    localStorage.setItem('selected_robot_id', robotId)
    const robot = robots.value.find(r => String(r.robot_id) === String(robotId))
    if (robot) {
      localStorage.setItem('selected_robot_info', JSON.stringify(robot))
      const vehicle = isVehicleType(robot.robot_type, robot.robot_id, robot.name)
      localStorage.setItem('selected_vehicle_type', vehicle ? 'four_wheel' : (robot.robot_type || 'dog'))
    } else if (robotId) {
      const vehicle = isVehicleType('', robotId)
      localStorage.setItem('selected_vehicle_type', vehicle ? 'four_wheel' : 'dog')
    }
  }

  // 更新指定机器人的头像 URL 并同步缓存
  const updateRobotAvatarUrl = (robotId: string, avatarUrl: string | null) => {
    const idx = robots.value.findIndex(r => String(r.robot_id) === String(robotId))
    if (idx !== -1) {
      robots.value[idx] = {
        ...robots.value[idx],
        avatar_url: avatarUrl
      }
      if (String(selectedRobotId.value) === String(robotId)) {
        localStorage.setItem('selected_robot_info', JSON.stringify(robots.value[idx]))
      }
    }
  }

  // 从本地缓存恢复设备列表
  const hydrateFromCache = () => {
    try {
      const cached = JSON.parse(localStorage.getItem('cached_devices') || '[]')
      if (Array.isArray(cached) && cached.length > 0) {
        devices.value = cached as Device[]
      }
    } catch (_e) {
      // ignore
    }
  }

  // 根据SN获取设备
  const getDeviceBySn = (deviceSn: string) => {
    return devices.value.find(device => device.device_sn === deviceSn)
  }

  // 获取机场SN列表
  const getDockSns = () => {
    return docks.value.map(dock => dock.device_sn)
  }

  // 获取无人机SN列表
  const getDroneSns = () => {
    return drones.value.map(drone => drone.device_sn)
  }

  return {
    devices,
    robots,
    docks,
    drones,
    selectedDockSn,
    selectedRobotId,
    selectedDock,
    selectedRobot,
    isVehicle,
    selectedVehicleType,
    setDevices,
    setRobots,
    setSelectedDock,
    setSelectedRobot,
    updateRobotAvatarUrl,
    hydrateFromCache,
    getDeviceBySn,
    getDockSns,
    getDroneSns
  }
})