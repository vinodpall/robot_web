import { apiClient, API_BASE_URL, type ApiResponse, type PaginatedResponse } from './config'
import type { User, Mission, MissionRecord, Alert, Role, Device, HmsAlert, VisionAlert, VisionAlertsResponse, Permission, Robot, RobotsResponse } from '../types'
import { getCurrentConfig } from '../config/environment'

// 前端接口服务定义
export const authApi = {
  login: (username: string, password: string) => {
    const formData = new URLSearchParams()
    formData.append('username', username)
    formData.append('password', password)

    return fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: formData
    }).then(response => {
      if (!response.ok) {
        return response.json().then(errorData => {
          console.error('Login error:', response.status, errorData)
          throw new Error(`HTTP error! status: ${response.status}`)
        })
      }
      return response.json()
    })
  },

  logout: () => {
    return apiClient.post<ApiResponse>('/auth/logout')
  },

  getCurrentUser: () => {
    return apiClient.get<ApiResponse<User>>('/auth/me')
  },

  refreshToken: () => {
    return apiClient.post<ApiResponse<{ token: string }>>('/auth/refresh')
  }
}

export const userApi = {
  getUsers: (params?: { skip?: number; limit?: number; search?: string }) => {
    return apiClient.get<User[]>('/users/', params)
  },

  getUser: (id: string | number) => {
    return apiClient.get<User>(`/users/${id}`)
  },

  // 获取指定用户可用机器人列表
  getUserRobots: (userId: string | number) => {
    return apiClient.get<Robot[]>(`/users/${userId}/robots`)
  },

  createUser: (userData: { username: string; email?: string; full_name?: string; password: string }) => {
    return apiClient.post<User>('/auth/register', userData)
  },

  updateUser: (id: string | number, userData: { username?: string; email?: string; full_name?: string; password?: string; is_active?: boolean }) => {
    return apiClient.patch<User>(`/users/${id}`, userData)
  },

  deleteUser: (id: string | number) => {
    return apiClient.delete(`/users/${id}`)
  },

  assignRole: (userId: number, roleId: number) => {
    return apiClient.post(`/users/${userId}/roles/${roleId}`)
  },

  removeRole: (userId: number, roleId: number) => {
    return apiClient.delete(`/users/${userId}/roles/${roleId}`)
  },

  syncUserRole: (userId: number, roleIds: number[]) => {
    return apiClient.post(`/users/${userId}/roles`, { role_ids: roleIds })
  },

  // 批量同步用户机器人
  syncUserRobots: (userId: number, robotIds: number[]) => {
    return apiClient.post(`/users/${userId}/robots`, { robot_ids: robotIds })
  }
}

export const missionApi = {
  getMissions: (params?: { page?: number; pageSize?: number; status?: string; droneId?: string }) => {
    return apiClient.get<ApiResponse<PaginatedResponse<Mission>>>('/missions', params)
  },

  getMission: (id: string) => {
    return apiClient.get<ApiResponse<Mission>>(`/missions/${id}`)
  },

  createMission: (missionData: Partial<Mission>) => {
    return apiClient.post<ApiResponse<Mission>>('/missions', missionData)
  },

  updateMission: (id: string, missionData: Partial<Mission>) => {
    return apiClient.put<ApiResponse<Mission>>(`/missions/${id}`, missionData)
  },

  deleteMission: (id: string) => {
    return apiClient.delete<ApiResponse>(`/missions/${id}`)
  },

  startMission: (id: string) => {
    return apiClient.post<ApiResponse>(`/missions/${id}/start`)
  },

  stopMission: (id: string) => {
    return apiClient.post<ApiResponse>(`/missions/${id}/stop`)
  },

  pauseMission: (id: string) => {
    return apiClient.post<ApiResponse>(`/missions/${id}/pause`)
  },

  resumeMission: (id: string) => {
    return apiClient.post<ApiResponse>(`/missions/${id}/resume`)
  }
}

export const missionRecordApi = {
  getMissionRecords: (params?: { page?: number; pageSize?: number; status?: string; startDate?: string; endDate?: string }) => {
    return apiClient.get<ApiResponse<PaginatedResponse<MissionRecord>>>('/mission-records', params)
  },

  getMissionRecord: (id: string) => {
    return apiClient.get<ApiResponse<MissionRecord>>(`/mission-records/${id}`)
  },

  deleteMissionRecord: (id: string) => {
    return apiClient.delete<ApiResponse>(`/mission-records/${id}`)
  }
}

export const alertApi = {
  getAlerts: (params?: { page?: number; pageSize?: number; status?: string; deviceType?: string }) => {
    return apiClient.get<ApiResponse<PaginatedResponse<Alert>>>('/alerts', params)
  },

  getAlert: (id: string) => {
    return apiClient.get<ApiResponse<Alert>>(`/alerts/${id}`)
  },

  markAsRead: (id: string) => {
    return apiClient.put<ApiResponse<Alert>>(`/alerts/${id}/read`)
  },

  markAllAsRead: () => {
    return apiClient.put<ApiResponse>('/alerts/read-all')
  },

  deleteAlert: (id: string) => {
    return apiClient.delete<ApiResponse>(`/alerts/${id}`)
  }
}

export const roleApi = {
  getRoles: (params?: { skip?: number; limit?: number; search?: string }) => {
    return apiClient.get<Role[]>('/roles/', params)
  },

  getRole: (id: string | number) => {
    return apiClient.get<Role>(`/roles/${id}`)
  },

  createRole: (roleData: { role_name: string; role_code: string; description: string }) => {
    return apiClient.post<Role>('/roles/', roleData)
  },

  updateRole: (id: string | number, roleData: { role_name: string; role_code: string; description: string }) => {
    return apiClient.patch<Role>(`/roles/${id}`, roleData)
  },

  deleteRole: (id: string | number) => {
    return apiClient.delete(`/roles/${id}`)
  },

  updateRolePermissions: (roleId: number, payload: { permission_ids: number[] }) => {
    return apiClient.post(`/roles/${roleId}/permissions`, payload)
  }
}

export const systemApi = {
  getSystemStatus: () => {
    return apiClient.get<ApiResponse<{
      totalDocks: number
      onlineDocks: number
      totalDrones: number
      onlineDrones: number
      activeMissions: number
      unreadAlerts: number
    }>>('/system/status')
  },

  getSystemHealth: () => {
    return apiClient.get<ApiResponse<{
      status: string
      uptime: number
      version: string
      lastCheck: string
    }>>('/system/health')
  }
}

export const deviceApi = {
  getDevices: (params?: { skip?: number; limit?: number; keyword?: string }) => {


    return apiClient.get<Device[]>('/devices/', params)
  },

  getDevice: (deviceSn: string) => {
    return apiClient.get<Device>(`/devices/${deviceSn}`)
  },

  updateDevice: (deviceSn: string, deviceData: Partial<Device>) => {
    return apiClient.put<Device>(`/devices/${deviceSn}`, deviceData)
  },

  deleteDevice: (deviceSn: string) => {
    return apiClient.delete(`/devices/${deviceSn}`)
  }
}

export const hmsApi = {
  getDeviceHms: (deviceSn: string) => {
    return apiClient.get<HmsAlert[]>(`/hms/devices/${deviceSn}/hms`)
  }
}

export const livestreamApi = {
  getCapacity: () => {
    return apiClient.get<{
      available_devices: Array<{
        sn: string
        available_video_number: number
        coexist_video_number_max: number
        camera_list: Array<{
          camera_index: string
          available_video_number: number
          coexist_video_number_max: number
          video_list: Array<{
            video_index: string
            video_type: string
            switchable_video_types: string[]
          }>
        }>
      }>
      total_devices: number
      total_cameras: number
      total_videos: number
    }>('/livestream/capacity')
  },

  startLivestream: (deviceSn: string, data: {
    video_id: string
  }) => {
    return apiClient.post<{
      message: string
      bid: string
      push_url: string
      play_urls: {
        rtmp: string
        http_flv: string
        hls: string
      }
      protocol: string
    }>(`/livestream/devices/${deviceSn}/livestream/start`, data)
  },

  changeLens: (deviceSn: string, data: {
    video_id: string
    video_type: string
  }) => {
    return apiClient.post<{
      message: string
      bid: string
    }>(`/livestream/devices/${deviceSn}/livestream/lens-change`, data)
  },

  setQuality: (deviceSn: string, data: {
    video_id: string
    video_quality: number
  }) => {
    return apiClient.post<{
      message: string
      bid: string
    }>(`/livestream/devices/${deviceSn}/livestream/set-quality`, data)
  },

  setScreenSplit: (deviceSn: string, data: {
    payload_index: string
    enable: boolean
  }) => {
    return apiClient.post<{
      message: string
      code: number
    }>(`/control/devices/${deviceSn}/camera/screen-split`, data)
  }
}

export const permissionApi = {
  // ??????
  getAllPermissions: () => {
    return apiClient.get<Permission[]>('/permissions/')
  },
  // ????
  createPermission: (permissionData: {
    permission_name: string
    permission_code: string
    description: string
    resource: string
    action: string
  }) => {
    return apiClient.post<Permission>('/permissions/', permissionData)
  },
  // ????
  deletePermission: (permissionId: string | number) => {
    return apiClient.delete(`/permissions/${permissionId}`)
  },
  // 获取用户权限
  getUserPermissions: (userId: number) => {
    return apiClient.get<string[]>(`/users/${userId}/permissions/`)
  }
}

export const waylineApi = {
  getJobs: (workspaceId: string, params?: {
    page?: number;
    page_size?: number;
    status?: number;
    task_type?: number;
    wayline_type?: number;
    file_id?: string;
  }) => {
    return apiClient.get<{
      code: number
      message: string
      data: {
        data: Array<{
          job_id: string
          name: string
          file_id: string
          file_name: string
          dock_sn: string
          dock_name: string
          workspace_id: string
          task_type: number
          wayline_type: number
          status: number
          progress: number | null
          out_of_control_action: number
          rth_altitude: number
          media_count: number
          uploaded_count: number
          username: string
          begin_time: string
          end_time: string | null
          execute_time: string | null
          completed_time: string | null
          error_code: string | null
          create_time: string
          update_time: string
          uploading: boolean
        }>
        pagination: {
          page: number
          page_size: number
          total: number
          pages: number
        }
      }
    }>(`/wayline/workspaces/${workspaceId}/jobs`, params)
  },

  getWaylineFiles: (workspaceId: string, params?: {
    page?: number
    page_size?: number
    name?: string
  }) => {
    return apiClient.get<{
      code: number
      message: string
      data: {
        data: Array<{
          wayline_id: string
          name: string
          object_key: string
          sign: string
          drone_model_key: string
          payload_model_keys: string
          template_types: string
          favorited: boolean
          create_time: string
          update_time: string
          waypoint_count: number
          action_count: number
          action_types: string[]
          height_range: {
            min: number
            max: number
          }
        }>
        pagination: {
          total: number
          page: number
          page_size: number
        }
      }
    }>(`/wayline/workspaces/${workspaceId}/files`, params)
  },

  getWaylineDetail: (workspaceId: string, waylineId: string) => {
    return apiClient.get<{
      code: number
      message: string
      data: {
        wayline_id: string
        name: string
        object_key: string
        sign: string
        drone_model_key: string
        payload_model_keys: string
        template_types: string
        favorited: boolean
        create_time: string
        update_time: string
        mission_config: {
          flyToWaylineMode: string
          finishAction: string
          exitOnRCLost: string
          executeRCLostAction: string
          takeOffSecurityHeight: string
          globalTransitionalSpeed: string
          globalRTHHeight: string
          droneInfo: any
          payloadInfo: any
        }
        waylines: Array<{
          templateId: string
          waylineId: string
          executeHeightMode: string
          autoFlightSpeed: string
          waypointCount: number
          waypoints: Array<{
            index: number
            coordinates: [number, number]
            executeHeight: number
            waypointSpeed: number
            headingParam: {
              mode: string
              angle: string
              pathMode: string
            }
            turnParam: {
              mode: string
              dampingDist: string
            }
            actions: Array<{
              actionId: string
              type: string
              typeName: string
              params: any
              trigger: {
                type: string
                param: string
              }
              groupInfo: {
                actionGroupId: string
                startIndex: string
                endIndex: string
                mode: string
              }
            }>
          }>
        }>
        summary: {
          totalWaypoints: number
          totalActions: number
          actionTypes: string[]
          waypointRange: {
            minHeight: number
            maxHeight: number
          }
          speedRange: {
            min: number
            max: number
          }
        }
      }
    }>(`/wayline/workspaces/${workspaceId}/files/${waylineId}`)
  },

  deleteWaylineFile: (workspaceId: string, waylineId: string) => {
    return apiClient.delete<{
      code: number
      message: string
    }>(`/wayline/workspaces/${workspaceId}/files/${waylineId}`)
  },

  createJob: (workspaceId: string, data: {
    name: string
    dock_sn: string
    file_id: string
    task_type: number
    out_of_control_action: number
    rth_altitude: number
    rth_mode: number
    exit_wayline_when_rc_lost: number
    wayline_precision_type: number
    begin_time?: string | null
    end_time?: string | null
    execute_time?: string
    enable_vision?: boolean
    vision_algorithms?: number[]
    vision_threshold?: number
    recurrence_config?: {
      recurrence_type: string // e.g. 'date_range'
      start_date: string      // YYYY-MM-DD
      end_date: string        // YYYY-MM-DD
    }
  }) => {
    return apiClient.post<{
      code: number
      message: string
      data: {
        job_id: string
        name: string
        file_id: string
        file_name: string
        dock_sn: string
        dock_name: string
        workspace_id: string
        task_type: number
        wayline_type: number
        status: number
        progress: number
        out_of_control_action: number
        rth_altitude: number
        media_count: number
        uploaded_count: number
        username: string
        begin_time: string
        end_time: string
        execute_time: string
        completed_time: string
        error_code: number
        create_time: string
        update_time: string
        uploading: boolean
      }
    }>(`/wayline/workspaces/${workspaceId}/flight-tasks`, data)
  },

  getWaylineProgress: (workspaceId: string, dockSn: string) => {
    return apiClient.get<{
      code: number
      message: string
      data: {
        dock_sn: string
        job_id: string
        status: string
        progress: {
          current_step: number
          percent: number
          current_waypoint_index: number
          total_waypoints: number
        }
        ext: {
          current_waypoint_index: number
          media_count: number
          flight_id: string
          track_id: string
          wayline_mission_state: number
          wayline_id: number
        }
        timestamp: number
        result: number
      }
    }>(`/wayline/workspaces/${workspaceId}/docks/${dockSn}/progress`)
  },

  getWaylineJobDetail: (workspaceId: string, jobId: string) => {
    return apiClient.get<{
      code: number
      message: string
      data: {
        job_id: string
        name: string
        file_id: string
        file_name: string
        dock_sn: string
        dock_name: string
        workspace_id: string
        task_type: number
        wayline_type: number
        status: number
        progress: any
        out_of_control_action: number
        rth_altitude: number
        media_count: number
        uploaded_count: number
        username: string
        begin_time: string
        end_time: string | null
        execute_time: string | null
        completed_time: string | null
        error_code: string | null
        create_time: string
        update_time: string
        uploading: boolean
      }
    }>(`/wayline/workspaces/${workspaceId}/jobs/${jobId}`)
  },

  deleteJob: (workspaceId: string, jobId: string) => {
    return apiClient.delete<{
      code: number
      message: string
    }>(`/wayline/workspaces/${workspaceId}/jobs/${jobId}`)
  },

  cancelReturnHome: (workspaceId: string, dockSn: string) => {
    return apiClient.post<{
      code: number
      message: string
    }>(`/wayline/workspaces/${workspaceId}/docks/${dockSn}/cancel-return-home`)
  },

  stopJob: (workspaceId: string, jobId: string) => {
    return apiClient.post<{
      code: number
      message: string
    }>(`/wayline/workspaces/${workspaceId}/jobs/${jobId}/stop`)
  },

  pauseJob: (workspaceId: string, jobId: string) => {
    return apiClient.post<{
      code: number
      message: string
    }>(`/wayline/workspaces/${workspaceId}/jobs/${jobId}/pause`)
  },

  resumeJob: (workspaceId: string, jobId: string) => {
    return apiClient.post<{
      code: number
      message: string
    }>(`/wayline/workspaces/${workspaceId}/jobs/${jobId}/resume`)
  },

  executeJob: (workspaceId: string, jobId: string, algorithmData?: {
    enable_vision?: boolean
    vision_algorithms?: number[]
    vision_threshold?: number
  }) => {
    return apiClient.post<{
      code: number
      message: string
    }>(`/wayline/workspaces/${workspaceId}/jobs/${jobId}/execute`, algorithmData)
  },

  getFlightStatistics: (workspaceId: string, days?: number) => {
    return apiClient.get<{
      code: number
      message: string
      data: {
        summary: {
          total_tasks: number
          completed_tasks: number
          failed_tasks: number
          canceled_tasks: number
          in_progress_tasks: number
          total_flight_time: number
          total_distance: number
          total_media_count: number
        }
        daily_stats: Array<{
          date: string
          total_tasks: number
          completed_tasks: number
          failed_tasks: number
          canceled_tasks: number
          in_progress_tasks: number
          total_flight_time: number
          total_distance: number
          total_media_count: number
        }>
        status_stats: Array<{
          status: number
          status_name: string
          count: number
          percentage: number
        }>
        date_range: {
          start_date: string
          end_date: string
        }
      }
    }>(`/wayline/workspaces/${workspaceId}/reports/flight-statistics`, days ? { days } : {})
  }
}

export const mediaApi = {
  getMediaFiles: (params?: {
    job_id?: string
    page?: number
    page_size?: number
  }) => {
    return apiClient.get<{
      items: Array<{
        file_id: string
        file_name: string
        workspace_id: string
        drone_sn: string
        job_id: string
        is_original: boolean
        create_time: number
        thumbnail: string | null
      }>
      total: number
      page: number
      page_size: number
      has_more: boolean
    }>('/media/files', params)
  },

  downloadMediaFile: (fileId: string) => {
    return apiClient.get(`/media/download/${fileId}`, {}, {
      responseType: 'blob'
    } as any)
  }
}

export const visionApi = {
  getAlerts: (workspaceId: string, params?: {
    device_sn?: string
    job_id?: string
    alert_level?: string
    status?: string
    limit?: number
    offset?: number
  }) => {
    return apiClient.get<VisionAlertsResponse>(`/workspaces/${workspaceId}/vision/alerts`, params)
  },

  getAlert: (workspaceId: string, alertId: string) => {
    return apiClient.get<VisionAlert>(`/workspaces/${workspaceId}/vision/alerts/${alertId}`)
  },

  handleAlert: (workspaceId: string, alertId: string, data: {
    status: 'HANDLED' | 'IGNORED'
    handle_note?: string
  }) => {
    return apiClient.put<VisionAlert>(`/workspaces/${workspaceId}/vision/alerts/${alertId}`, data)
  },

  updateAlertStatus: (workspaceId: string, alertId: string, data: {
    status: 'HANDLED' | 'IGNORED'
    handle_note?: string
  }) => {
    return apiClient.put<VisionAlert>(`/workspaces/${workspaceId}/vision/alerts/${alertId}/status`, data)
  },

  deleteLogs: (robotId: string, data: {
    start_time: string
    end_time: string
    type: 'all'
  }) => {
    return apiClient.post(`/vision/${robotId}/delete_logs`, data)
  },

  // 获取 LLM 提示词列表
  getLlmPrompts: (robotId: string, refresh = false) => {
    return apiClient.get<LlmPromptsResponse>(`/vision/${robotId}/llm_prompts`, { refresh })
  },

  // 设置/新增/修改 LLM 提示词
  setLlmPrompt: async (robotId: string, data: {
    prompt_key?: string
    prompt?: string
    cn_name: string
    cam_key?: string
  }) => {
    try {
      return await apiClient.post<{
        msg?: {
          result: number
          error_msg?: string
          prompt_key?: string
          repushed_cams?: string[]
        }
        data?: any
        request_id?: string
      }>(`/vision/${robotId}/llm_prompt`, data)
    } catch (err: any) {
      if (err?.status === 404 || (typeof err === 'string' && err.includes('404'))) {
        return await apiClient.post(`/vision/${robotId}/llm_prompts`, data)
      }
      throw err
    }
  },

  // 删除自定义 LLM 提示词
  deleteLlmPrompt: async (robotId: string, promptKey: string) => {
    try {
      return await apiClient.delete<{
        msg?: {
          result: number
          error_msg?: string
          prompt_key?: string
        }
        data?: any
        request_id?: string
      }>(`/vision/${robotId}/llm_prompt`, { prompt_key: promptKey })
    } catch (err: any) {
      if (err?.status === 404 || (typeof err === 'string' && err.includes('404'))) {
        return await apiClient.delete(`/vision/${robotId}/llm_prompts`, { prompt_key: promptKey })
      }
      throw err
    }
  }
}

export interface LlmPromptItem {
  prompt_key: string
  cn_name: string
  prompt: string
}

export interface LlmPromptsResponse {
  data: {
    llm_itypes: number[]
    refreshed: boolean
    prompts: LlmPromptItem[]
  }
  request_id: string
}

export const robotApi = {
  getRobots: (params?: { skip?: number; limit?: number }) => {
    return apiClient.get<RobotsResponse>('/robots', params)
  },
  getRobotDetail: (robotId: string) => {
    return apiClient.get<Robot>(`/robots/${encodeURIComponent(robotId)}`)
  },
  updateRobot: (robotId: string, data: Partial<Robot>) => {
    return apiClient.put<Robot>(`/robots/${encodeURIComponent(robotId)}`, data)
  },
  uploadRobotAvatar: (robotId: string, file: File | Blob, filename?: string) => {
    const formData = new FormData()
    if (file instanceof File) {
      formData.append('file', file, filename || file.name)
    } else {
      formData.append('file', file, filename || 'avatar.webp')
    }
    return apiClient.post<{ message: string; avatar_url: string }>(
      `/robots/${encodeURIComponent(robotId)}/avatar`,
      formData
    )
  },
  deleteRobotAvatar: (robotId: string) => {
    return apiClient.delete<{ message: string }>(
      `/robots/${encodeURIComponent(robotId)}/avatar`
    )
  }
}

export const dogApi = {
  sendCommand: (robotId: string, data: { command_name: string }) => {
    return apiClient.post(`/dog/${robotId}/dog_command`, data)
  }
}

export const navigationApi = {
  getMapList: (robotId: string, signal?: AbortSignal) => {
    return apiClient.get<{ msg: { error_code: number; error_msg: string; result: string[] }; request_id: string }>(`/navigation/${robotId}/map_list`, undefined, { signal })
  },
  deleteMap: (robotId: string, mapName: string) => {
    return apiClient.delete(`/navigation/${robotId}/map/${mapName}`)
  },
  controlNavigation: (robotId: string, data: { action: number; map_name: string }) => {
    return apiClient.post(`/navigation/${robotId}/ctrl_nav`, data)
  },
  getTrackList: (robotId: string, signal?: AbortSignal) => {
    return apiClient.get<{ msg: { error_code: number; error_msg: string; result: string[] }; request_id: string }>(`/navigation/${robotId}/track_list`, undefined, { signal })
  },
  getTaskpointList: (robotId: string, trackName: string, signal?: AbortSignal) => {
    return apiClient.get<{ msg: { error_code: number; error_msg: string; result: string[] }; request_id: string }>(`/navigation/${robotId}/taskpoint_list`, { track_name: trackName }, { signal })
  },
  getAllTrackTaskList: (robotId: string, signal?: AbortSignal) => {
    return apiClient.get<{
      data: Array<{
        createtime: string;
        no_switch: string;
        preset?: string;
        remark?: string;
        task_id: string;
        theta: string;
        time: string;
        track_name: string;
        track_point_name: string;
        type: string;
        type_text: string;
        x: string;
        y: string;
        z?: string;
        cam_key?: string;
        extra?: string;
        gait?: string;
        ground?: string;
        nostop?: string;
        presetID?: string;
        type_id?: string;
      }>;
      request_id: string;
    }>(`/tracks/${robotId}/alltask_list`, undefined, { signal })
  },
  getPointTaskList: (robotId: string, signal?: AbortSignal) => {
    return apiClient.get<{ data: { isStart: boolean; task_id: string; task_name: string; taskcontent: any[] }[]; request_id: string }>(`/taskpoints/${robotId}/task_list`, undefined, { signal })
  },
  updatePointTaskList: (robotId: string, data: { data: { task_id: string; task_name: string; taskcontent: any[] }[] }) => {
    return apiClient.post<{ 
      message: string; 
      response: { 
        data: { isStart: boolean; task_id: string; task_name: string; taskcontent: any[] }[]; 
        request_id: string 
      } 
    }>(`/taskpoints/${robotId}/task_list`, data)
  },
  startPointTask: (robotId: string, data: {
    id: string;
    sn: string;
  }) => {
    return apiClient.post(`/taskpoints/${robotId}/start_task`, data)
  },
  stopPointTask: (robotId: string, data: {
    id: string;
    sn: string;
  }) => {
    return apiClient.post(`/taskpoints/${robotId}/stop_task`, data)
  },
  getMultiTaskList: (robotId: string, signal?: AbortSignal) => {
    return apiClient.get<{ msg: { multitask_id: string; multitask_name: string; multitask_list: any[] }[]; request_id: string }>(`/multitasks/${robotId}/multitask_list`, undefined, { signal })
  },
  getTaskTypeList: (robotId: string) => {
    return apiClient.get<{
      data: Array<{
        type: string;
        type_text: string;
        iType: number;
        single: boolean;
        cn_name: string;
      }>;
      request_id: string;
    }>(`/taskpoints/${robotId}/task_type_list`)
  },
  startTrack: (robotId: string, data: {
    obs_mode: number;
    track_name: string;
    taskpoint_name: string;
    gait_name: string;
    ground: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/check_exit_charge`, data)
  },
  cancelTrack: (robotId: string, data: {
    action: number;
    wait: number;
    obs_mode: number;
    track_name: string;
    taskpoint_name: string;
    circle?: number;
  }) => {
    return apiClient.post(`/navigation/${robotId}/start_track`, data)
  },
  stopTrack: (robotId: string, data: {
    action: number;
    wait: number;
    obs_mode: number;
    track_name: string;
    taskpoint_name: string;
    circle?: number;
  }) => {
    return apiClient.post(`/navigation/${robotId}/start_track`, data)
  },
  addTrackPoint: (robotId: string, data: any) => {
    return apiClient.post(`/tracks/${robotId}/add_track_point`, data)
  },
  updateTaskPoint: (robotId: string, data: any) => {
    return apiClient.put(`/tracks/${robotId}/update_taskpoint`, data)
  },
  deleteTrackPoint: (robotId: string, data: any) => {
    return apiClient.delete(`/tracks/${robotId}/delete_track_point`, data)
  },
  deleteTaskpointFile: (robotId: string, data: { action: number; track_name: string; taskpoint_name: string }) => {
    return apiClient.post(`/navigation/${robotId}/delete_taskpoint_file`, data)
  },
  updateTrackTaskList: (robotId: string, trackName: string, taskPointName: string, data: { data: any[] }) => {
    return apiClient.post<{
      message: string;
      response: {
        data: any[];
        request_id: string;
      }
    }>(`/tracks/${robotId}/task_list`, { track_name: trackName, track_point_name: taskPointName, ...data })
  },
  msfControl: (robotId: string, data: {
    action: number;
    mode: number;
    session: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/msf_control`, data)
  },
  dataRecord: (robotId: string, data: {
    action: number;
    data_name: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/data_record`, data)
  },
  slamOnline: (robotId: string, data: {
    action: number;
    map_name?: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/slam_online`, data)
  },
  slam: (robotId: string, data: {
    action: number;
    data_name: string;
    map_name: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/slam`, data)
  },
  changePcd: (robotId: string, data: {
    action: number;
    map_name: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/change_pcd`, data)
  },
  createMsfData: (robotId: string, data: {
    session: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/create_msf_data`, data)
  },
  insControl: (robotId: string, data: {
    action: number;
    ref_map?: string;
  }) => {
    return apiClient.post<{
      message?: string;
      response?: {
        msg?: {
          result?: number;
          error_code?: string | number;
          error_msg?: string;
        };
        request_id?: string;
      };
      msg?: {
        result?: number;
        error_code?: string | number;
        error_msg?: string;
      };
      request_id?: string;
    }>(`/navigation/${robotId}/ins_control`, data)
  },
  setInsOrigin: (robotId: string, data: {
    action: number;
  }) => {
    return apiClient.post<{
      message?: string;
      response?: {
        msg?: {
          error_code?: number;
          error_msg?: string;
          result?: number;
        };
        request_id?: string;
      };
      msg?: {
        error_code?: number;
        error_msg?: string;
        result?: number;
      };
      request_id?: string;
    }>(`/navigation/${robotId}/set_ins_origin`, data)
  },
  initINS: (robotId: string, data: {
    action: number;
  }) => {
    return apiClient.post<{
      message?: string;
      response?: {
        msg?: {
          error_code?: number;
          error_msg?: string;
          result?: number;
        };
        request_id?: string;
      };
      msg?: {
        error_code?: number;
        error_msg?: string;
        result?: number;
      };
      request_id?: string;
    }>(`/navigation/${robotId}/set_ins_origin`, data)
  },
  getInsOrigin: (robotId: string, options?: { signal?: AbortSignal }) => {
    return apiClient.get<{
      message?: string;
      response?: {
        msg?: {
          latitude?: number;
          longitude?: number;
          altitude?: number;
          result: number;
          error_code?: number;
          error_msg?: string;
        };
        request_id?: string;
      };
      msg?: {
        latitude?: number;
        longitude?: number;
        altitude?: number;
        result: number;
        error_code?: number;
        error_msg?: string;
      };
      request_id?: string;
    }>(`/navigation/${robotId}/ins_origin`, undefined, { signal: options?.signal })
  },
  setSpeed: (robotId: string, data: { speed: number }) => {
    return apiClient.post(`/speed/${robotId}/set_speed`, data)
  },
  getCurrentSpeed: (robotId: string) => {
    return apiClient.get(`/speed/${robotId}/current_speed`)
  },
  softwareStop: (robotId: string, data: { control: number }) => {
    return apiClient.post(`/speed/${robotId}/software_stop`, data)
  },
  chassisControl: (robotId: string, data: { v: number; w: number }) => {
    return apiClient.post(`/navigation/${robotId}/chassis_control`, data)
  },
  startMultiTaskGroup: (robotId: string, data: {
    multitask_name: string;
    multitask_id: string;
    middle_start: number;
    action: number;
  }) => {
    return apiClient.post(`/multitasks/${robotId}/start_multitask_group`, data)
  },
  cancelMultiTaskGroup: (robotId: string) => {
    return apiClient.post(`/multitasks/${robotId}/cancel_multitask_group`, {})
  },
  createMultiTaskGroup: (robotId: string, data: { multitask_name: string }) => {
    return apiClient.post(`/multitasks/${robotId}/multitask_group`, data)
  },
  deleteMultiTaskGroup: (robotId: string, data: { multitask_id: string }) => {
    return apiClient.delete(`/multitasks/${robotId}/multitask_group`, data)
  },
  addTaskToMultiTaskGroup: (robotId: string, data: {
    multitask_id: string;
    task_data: {
      map_name: string;
      task_name: string;
      task_pointname: string;
      task_type: string;
      circle: number;
      task_id: string;
      obs_mode: string;
      is_origin_publish: number;
      start_mode: number;
      gait: string;
      ground: string;
    };
  }) => {
    return apiClient.post(`/multitasks/${robotId}/multitask`, data)
  },
  updateTaskInMultiTaskGroup: (robotId: string, data: {
    multitask_id: string;
    task_data: {
      map_name: string;
      task_name: string;
      task_pointname: string;
      task_type: string;
      circle: number;
      task_id: string;
      obs_mode: string;
      is_origin_publish: number;
      start_mode: number;
      gait: string;
      ground: string;
    };
  }) => {
    return apiClient.put(`/multitasks/${robotId}/multitask`, data)
  },
  deleteTaskFromMultiTaskGroup: (robotId: string, data: {
    multitask_id: string;
    child_id: string;
  }) => {
    return apiClient.delete(`/multitasks/${robotId}/multitask`, data)
  },
  swapTaskOrder: (robotId: string, data: {
    multitask_id: string;
    child_id: string;
    order: string;
  }) => {
    return apiClient.post(`/multitasks/${robotId}/order_swap`, data)
  },
  getScheduledTasks: (robotId: string, params?: {
    track_name?: string;
    track_point_name?: string;
  }) => {
    return apiClient.get<{
      data: Array<{
        id: string;
        sn: string;
        start_time: string;
        status: number;
        track_name: string;
        track_point_name: string;
      }>;
      request_id: string;
    }>(`/scheduled/${robotId}/scheduled_tasks`, params || {})
  },
  createScheduledTask: (robotId: string, data: {
    track_name: string;
    track_point_name: string;
    start_time: string;
  }) => {
    return apiClient.post<{
      message: string;
      track_name: string;
      track_point_name: string;
      response: {
        msg: {
          error_code: number;
          error_msg: string;
          result: Array<{
            id: string;
            sn?: string;
            start_time: string;
            status: number;
            track_name: string;
            track_point_name: string;
          }>;
        };
        request_id: string;
      };
    }>(`/scheduled/${robotId}/scheduled_tasks`, data)
  },
  deleteScheduledTask: (robotId: string, taskId: string) => {
    return apiClient.delete(`/scheduled/${robotId}/scheduled_tasks`, {
      id: taskId
    })
  },
  createTaskpointFile: (robotId: string, data: {
    track_name: string;
    keypoint_name: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/create_taskpoint_file`, data)
  },
  setObsHandle: (robotId: string, data: {
    action: number;
  }) => {
    return apiClient.post(`/navigation/${robotId}/set_obs_handle`, data)
  },
  useGps: (robotId: string, data: {
    action: number;
  }) => {
    return apiClient.post(`/navigation/${robotId}/use_gps`, data)
  },
  setOriginPoint: (robotId: string, data: {
    map_name: string;
  }) => {
    return apiClient.post(`/navigation/${robotId}/set_origin_point`, data)
  },
  getGpsStatus: (robotId: string) => {
    return apiClient.get<{ msg: { error_code: number; error_msg: string; result: number }; request_id: string }>(`/navigation/${robotId}/use_gps`)
  },
  getDataList: (robotId: string) => {
    return apiClient.get<{ msg: { error_code: number; error_msg: string; result: string[] }; request_id: string }>(`/navigation/${robotId}/data_list`)
  },
  deleteDataPackage: (robotId: string, dataName: string) => {
    return apiClient.delete(`/navigation/${robotId}/data/${dataName}`)
  },
  getNavigationList: (robotId: string, mapName: string, path?: string, _robotIp?: string) => {
    const params: Record<string, any> = { map_name: mapName }
    if (path) params.path = path
    return apiClient.get<{ code: number; msg: string; data: any[] }>(
      `/robots/${encodeURIComponent(robotId)}/http/5000/navigation_list`,
      params
    )
  },
  getTrackLogFilterOptions: (
    robotId: string,
    fieldArray = 'content,task_group,tracking_route'
  ) => {
    return apiClient.get<{ data?: { content?: string[]; task_group?: string[]; tracking_route?: string[] } }>(
      `/robots/${encodeURIComponent(robotId)}/http/81/api/dxr_api/get_lists`,
      { field_array: fieldArray }
    )
  },
  getTrackLogList: (
    robotId: string,
    params: {
      page: number
      page_size: number
      type?: string
      map_name?: string
      content?: string
      tracking_route?: string
      task_group?: string
      start_create_time?: string
      end_create_time?: string
    }
  ) => {
    return apiClient.get<{
      data?: {
        data?: any[]
        total?: number
        page_size?: number
        current_page?: number
        last_page?: number
      }
    }>(
      `/robots/${encodeURIComponent(robotId)}/http/81/api/dxr_api/getLog`,
      params
    )
  },
  deleteNavigationData: (robotId: string, data: {
    map_name: string;
    type: string;
    pwd?: string;
    is_file?: number;
    path?: string;
    robot_ip?: string;
  }) => {
    const { robot_ip: _robotIp, ...bodyData } = data

    const params = new URLSearchParams()
    Object.entries(bodyData).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value))
      }
    })

    return apiClient.post<{ code: number; msg: string }>(
      `/robots/${encodeURIComponent(robotId)}/http/5000/navigation_delete`,
      params.toString(),
      {
      headers: {
        'content-type': 'application/x-www-form-urlencoded'
      }
    })
  },
  trackRecord: (robotId: string, data: { action: number; track_name: string }) => {
    return apiClient.post(`/navigation/${robotId}/track_record`, data)
  },
  deleteTrack: (robotId: string, data: { track_name: string }) => {
    return apiClient.post(`/navigation/${robotId}/delete_track`, data)
  },
  trajectorySmooth: (robotId: string, data: { track_name: string }) => {
    return apiClient.post(`/navigation/${robotId}/trajectory_smooth`, data)
  },
  exportTrackLog: (robotId: string, data: {
    map_name?: string;
    content?: string;
    task_group?: string;
    tracking_route?: string;
    start_time?: string;
    stoptime?: string;
    relinfo?: string;
    page_size?: number;
    page?: number;
  }) => {
    return apiClient.post(`/tracks/${robotId}/export_track_log`, data)
  },
  getTrackReportList: (robotId: string, params: { limit?: number }) => {
    return apiClient.get<{ data: Array<{
      id: number;
      detection_unit: any;
      track_pointname: string;
      track_startTime: number;
      track_endTime: number;
      task_status: string;
      total_inspection_point: string;
      finish_inspection_point: string;
      unfinish_inspection_point: string;
      normal_inspection_point: string;
      unnormal_inspection_point: string;
      environmental_information: string;
      report_name: string;
      create_date: string;
    }> }>(`/tracks/${robotId}/report_list`, params)
  },
  oneKeyRecharge: (robotId: string, data: { chargeIndex: number }) => {
    return apiClient.post(`/charging/${robotId}/one_key_recharge`, data)
  },
  pauseNavigation: (robotId: string, data: any = {}) => {
    return apiClient.post(`/navigation/${robotId}/nav_pause`, data)
  },
  stopNavStop: (robotId: string, data: { action: number }) => {
    return apiClient.post(`/navigation/${robotId}/stop_nav_stop`, data)
  },
  getPresets: (robotId: string, deviceName: string) => {
    return apiClient.get<{ list: { id: string | number; presetName: string }[]; code: number }>(`/ptz/${robotId}/presets`, { device_name: deviceName })
  },
  ptzControl: (
    robotId: string,
    data: {
      device_name: string
      status: string
      isPreset: number
      preset_state: string
    }
  ) => {
    return apiClient.post(`/ptz/${robotId}/control`, data)
  },
  ptzLocateCenter: (
    robotId: string,
    data: {
      device_name: string
      x1: number
      y1: number
      x2: number
      y2: number
    }
  ) => {
    return apiClient.post(`/ptz/${robotId}/locate_center`, data)
  },
  ptzGetSpeed: (
    robotId: string,
    deviceName: string
  ) => {
    return apiClient.get(`/ptz/${robotId}/speed/get`, { device_name: deviceName })
  },
  ptzSetSpeed: (
    robotId: string,
    data: {
      device_name: string
      speed: number
    }
  ) => {
    return apiClient.post(`/ptz/${robotId}/speed/set`, data)
  },
  setReloPose: (robotId: string, data: { x: number; y: number; theta: number }) => {
    return apiClient.post(`/navigation/${robotId}/set_relo_pose`, data)
  }
}



export interface CameraInfo {
  CamName: string
  CamKey: string
  CamType: string
  PtzName: string
  PtzType: string
  Ip: string
  UserName: string
  PassWord: string
  MainUrl: string
  SubUrl: string
  Scope?: string
}

export interface CameraConfigPayload {
  CamKey: string
  CamName?: string
  MainUrl?: string
  SubUrl?: string
  Ip?: string
  UserName?: string
  PassWord?: string
  PtzName?: string
  CamType?: string
  PtzType?: string
}

export interface CameraConfigResponse {
  result: number
  cam_key: string
  created: boolean | null
  camera: CameraInfo | null
  changed_files: string[]
  restart_required: string[]
  warnings: string[]
}

export const cameraApi = {
  getCameraList: (robotId: string, signal?: AbortSignal) => {
    return apiClient.get<{ data: CameraInfo[]; request_id: string }>(`/cameras/${robotId}/list`, undefined, { signal })
  },
  saveCameraConfig: (robotId: string, data: CameraConfigPayload) => {
    return apiClient.post<CameraConfigResponse>(
      `/cameras/${encodeURIComponent(robotId)}/config`,
      data
    )
  },
  deleteCameraConfig: (robotId: string, camKey: string) => {
    return apiClient.delete<CameraConfigResponse>(
      `/cameras/${encodeURIComponent(robotId)}/config/${encodeURIComponent(camKey)}`
    )
  },
  startCameraStream: (robotId: string, camKey: string, useSubStream = false, signal?: AbortSignal) => {
    return apiClient.post<{ message: string; cam_key: string; stream_url: string; rtmp_push_url: string }>(
      `/cameras/${robotId}/stream/start`,
      { cam_key: camKey, use_sub_stream: useSubStream },
      { signal }
    )
  },
  stopCameraStream: (robotId: string, camKey: string) => {
    return apiClient.post<{ message: string }>(
      `/cameras/${robotId}/stream/stop`,
      { cam_key: camKey }
    )
  }
}

const MAP_DOWNLOAD_LOG_TTL_MS = 5000
const ROBOT_HTTP_FETCH_TIMEOUT_MS = 30000
const recentMapDownloadLogs = new Map<string, number>()

const encodeRobotHttpPath = (path: string): string => {
  const normalized = String(path || '').replace(/^\/+/, '')
  if (!normalized) return ''
  return normalized
    .split('/')
    .filter(Boolean)
    .map(segment => encodeURIComponent(segment))
    .join('/')
}

const decodeQueryLikePath = (value: string): string => {
  try {
    const decoded = decodeURIComponent(value)
    return decoded
  } catch {
    return value
  }
}

const buildRobotHttpUrl = (
  robotId: string,
  port: number,
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>
): string => {
  let cleanPath = String(path || '')
  if (!cleanPath.includes('?') && /%3F/i.test(cleanPath)) {
    cleanPath = decodeQueryLikePath(cleanPath)
  }
  const mergedQuery: Record<string, string | number | boolean | undefined | null> = { ...(query || {}) }

  // 兼容误传：若 path 自带 query（如 download_file?remote_path=...），拆分后合并到 query
  const qIdx = cleanPath.indexOf('?')
  if (qIdx >= 0) {
    const pathQuery = cleanPath.slice(qIdx + 1)
    cleanPath = cleanPath.slice(0, qIdx)
    const params = new URLSearchParams(pathQuery)
    params.forEach((value, key) => {
      if (mergedQuery[key] === undefined || mergedQuery[key] === null) {
        mergedQuery[key] = value
      }
    })
  }

  const encodedPath = encodeRobotHttpPath(cleanPath)
  const base = `${API_BASE_URL}/robots/${encodeURIComponent(robotId)}/http/${port}/${encodedPath}`
  const search = new URLSearchParams()
  Object.entries(mergedQuery).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      search.append(key, String(value))
    }
  })
  const qs = search.toString()
  return qs ? `${base}?${qs}` : base
}

const buildAuthHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

const fetchWithTimeout = async (
  url: string,
  options: RequestInit,
  timeoutMs = ROBOT_HTTP_FETCH_TIMEOUT_MS
): Promise<Response> => {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal
    })
  } finally {
    window.clearTimeout(timer)
  }
}

const logMapDownloadOnce = (key: string, message: string, error?: unknown) => {
  if (recentMapDownloadLogs.has(key)) return

  recentMapDownloadLogs.set(key, Date.now())
  window.setTimeout(() => {
    recentMapDownloadLogs.delete(key)
  }, MAP_DOWNLOAD_LOG_TTL_MS)

  if (error) {
    console.error(message, error)
    return
  }

  console.error(message)
}

export const mapFileApi = {
  MAP_FILES: ['tinyMap.pcd', 'gridMap.pgm', 'gridMap.yaml', 'gnss_origin.txt', 'scancontext/odom_key_frames.txt', 'task.json'],
  OPTIONAL_MAP_FILES: ['task.json'],

  downloadMapFile: async (
    robotId: string,
    mapName: string,
    fileName: string,
    suppressErrorLog = false
  ): Promise<Blob | null> => {
    const url = buildRobotHttpUrl(robotId, 5000, 'download_file', {
      remote_path: `/root/dxr_data/map/${mapName}/${fileName}`
    })
    const sourceTag = 'server'

    try {
      const response = await fetchWithTimeout(url, {
        method: 'GET',
        cache: 'no-store',
        headers: buildAuthHeaders()
      })

      if (!response.ok) {
        if (!suppressErrorLog) {
          logMapDownloadOnce(
            `${sourceTag}:${mapName}:${fileName}:status:${response.status}`,
            `[地图下载] 文件下载失败: ${mapName}/${fileName}，HTTP ${response.status}`
          )
        }
        return null
      }

      const blob = await response.blob()

      if (blob.type.includes('text/html')) {
        if (!suppressErrorLog) {
          logMapDownloadOnce(
            `${sourceTag}:${mapName}:${fileName}:html`,
            `[地图下载] 文件返回了 HTML 内容: ${mapName}/${fileName}`
          )
        }
        return null
      }

      return blob
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        if (!suppressErrorLog) {
          logMapDownloadOnce(
            `${sourceTag}:${mapName}:${fileName}:timeout`,
            `[地图下载] 请求超时(${ROBOT_HTTP_FETCH_TIMEOUT_MS}ms): ${mapName}/${fileName}`
          )
        }
        return null
      }
      if (!suppressErrorLog) {
        logMapDownloadOnce(
          `${sourceTag}:${mapName}:${fileName}:catch`,
          `[地图下载] 请求异常: ${mapName}/${fileName}`,
          error
        )
      }
      return null
    }
  },

  downloadAllMapFiles: async (robotId: string, mapName: string): Promise<Map<string, Blob>> => {
    const results = new Map<string, Blob>()
    const failedFiles: string[] = []

    for (const fileName of mapFileApi.MAP_FILES) {
      const blob = await mapFileApi.downloadMapFile(robotId, mapName, fileName, true)
      if (blob) {
        results.set(fileName, blob)
      } else if (!mapFileApi.OPTIONAL_MAP_FILES.includes(fileName)) {
        failedFiles.push(fileName)
      }
    }

    if (failedFiles.length > 0) {
      logMapDownloadOnce(
        `server:${mapName}:batch:${failedFiles.join(',')}`,
        `[地图下载] 地图 ${mapName} 有 ${failedFiles.length} 个文件下载失败: ${failedFiles.join(', ')}`
      )
    }

    return results
  },

  uploadMapFile: async (robotId: string, mapName: string, fileName: string, file: Blob): Promise<boolean> => {
    const remotePath = `/root/dxr_data/map/${mapName}`
    const url = buildRobotHttpUrl(robotId, 5000, 'upload_single_file')

    const formData = new FormData()
    formData.append('file', file, fileName)
    formData.append('remote_path', remotePath)

    console.log('[轨迹上传] 开始上传文件:', {
      url,
      remotePath,
      fileName,
      fileSize: file.size
    })

    try {
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        body: formData,
        headers: buildAuthHeaders()
      })

      if (!response.ok) {
        console.error(`[轨迹上传] 地图文件上传失败: ${fileName}, HTTP ${response.status}`)
        const responseText = await response.text()
        console.error('[轨迹上传] 服务端响应内容:', responseText)
        return false
      }
      console.log('trajectory upload success')
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.error(`[轨迹上传] 地图文件上传超时(${ROBOT_HTTP_FETCH_TIMEOUT_MS}ms): ${fileName}`)
        return false
      }
      console.error(`[轨迹上传] 地图文件上传异常: ${fileName}`, error)
      return false
    }
  },

  uploadTrajectoryFile: async (robotId: string, trajectoryName: string, file: Blob): Promise<boolean> => {
    const trackName = trajectoryName.replace(/\.txt$/i, '')
    const remotePath = `/root/dxr_data/trajectory/${trackName}`
    const fileName = `${trackName}.txt`
    const url = buildRobotHttpUrl(robotId, 5000, 'upload_single_file')

    const formData = new FormData()
    formData.append('file', file, fileName)
    formData.append('remote_path', remotePath)

    console.log('[轨迹上传] 开始上传文件:', {
      url,
      remotePath,
      fileName,
      fileSize: file.size
    })

    try {
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        body: formData,
        headers: buildAuthHeaders()
      })

      if (!response.ok) {
        console.error(`[轨迹上传] 轨迹文件上传失败: ${fileName}, HTTP ${response.status}`)
        const responseText = await response.text()
        console.error('[轨迹上传] 服务端响应内容:', responseText)
        return false
      }
      console.log('[轨迹上传] 上传成功')
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.error(`[轨迹上传] 轨迹文件上传超时(${ROBOT_HTTP_FETCH_TIMEOUT_MS}ms): ${fileName}`)
        return false
      }
      console.error(`[轨迹上传] 轨迹文件上传异常: ${fileName}`, error)
      return false
    }
  },

  uploadTrajectoryCustomFile: async (
    robotId: string,
    trajectoryName: string,
    fileName: string,
    file: Blob
  ): Promise<boolean> => {
    const trackName = trajectoryName.replace(/\.txt$/i, '')
    const remotePath = `/root/dxr_data/trajectory/${trackName}`
    const url = buildRobotHttpUrl(robotId, 5000, 'upload_single_file')

    const formData = new FormData()
    formData.append('file', file, fileName)
    formData.append('remote_path', remotePath)

    console.log('[轨迹自定义文件上传] 开始上传文件:', {
      url,
      remotePath,
      fileName,
      fileSize: file.size
    })

    try {
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        body: formData,
        headers: buildAuthHeaders()
      })

      if (!response.ok) {
        console.error(`[轨迹自定义文件上传] 文件上传失败: ${fileName}, HTTP ${response.status}`)
        const responseText = await response.text()
        console.error('[轨迹自定义文件上传] 服务端响应内容:', responseText)
        return false
      }
      console.log(`[轨迹自定义文件上传] 上传成功: ${fileName}`)
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.error(`[轨迹自定义文件上传] 文件上传超时(${ROBOT_HTTP_FETCH_TIMEOUT_MS}ms): ${fileName}`)
        return false
      }
      console.error(`[轨迹自定义文件上传] 文件上传异常: ${fileName}`, error)
      return false
    }
  },

  downloadTrajectoryFile: async (
    robotId: string,
    trajectoryName: string,
    forceNoCache = false
  ): Promise<Blob | null> => {
    const url = buildRobotHttpUrl(robotId, 5000, 'download_file', {
      remote_path: `/root/dxr_data/trajectory/${trajectoryName}/${trajectoryName}.txt`,
      ...(forceNoCache ? { _t: Date.now() } : {})
    })
    try {
      const response = await fetchWithTimeout(url, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          ...buildAuthHeaders(),
          ...(forceNoCache
            ? {
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                Pragma: 'no-cache',
                Expires: '0'
              }
            : {})
        }
      })
      if (!response.ok) {
        console.error(`[轨迹下载] 轨迹文件下载失败: ${trajectoryName}, HTTP ${response.status}`)
        return null
      }
      return await response.blob()
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        console.error(`[轨迹下载] 轨迹文件下载超时(${ROBOT_HTTP_FETCH_TIMEOUT_MS}ms): ${trajectoryName}`)
        return null
      }
      console.error(`[轨迹下载] 轨迹文件下载异常: ${trajectoryName}`, error)
      return null
    }
  }
}

export const operationLogApi = {
  getOperationLogs: (params: {
    page: number
    page_size: number
    user_id?: number | string
    robot_id?: string
    operation_type?: string
    start_time?: string
    end_time?: string
  }) => {
    return apiClient.get<{
      total: number
      items: Array<{
        id: number
        user_id: number
        username: string
        robot_id: string
        operation_type: string
        operation_desc: string
        request_data: string | null
        response_data: string | null
        ip_address: string | null
        created_at: string
      }>
    }>('/operation_logs', params)
  }
}

export type VoiceMediaState = 'connecting' | 'ready' | 'reconnecting'
export type VoiceSessionState = 'connecting' | 'active' | 'reconnecting'

export interface VoiceStatusResponse {
  enabled: boolean
  device_online: boolean
  audio_ready: boolean
  state: string
  can_talk: boolean
  reason: string | null
  session_id: string | null
}

export interface VoiceTicketResponse {
  session_id: string
  room: string
  participant: string
  peer_identity: string
  server_url: string
  token: string
  state: VoiceSessionState
  heartbeat_seconds: number
  connect_timeout_seconds: number
}

export interface VoiceHeartbeatResponse {
  state: VoiceSessionState
  device_state: string
  lease_seconds: number
  reason: string | null
}

export const voiceApi = {
  getStatus: (robotId: string) => {
    return apiClient.get<VoiceStatusResponse>(`/robots/${encodeURIComponent(robotId)}/voice/status`)
  },
  startSession: (robotId: string, data: { client_id: string; request_id: string }) => {
    return apiClient.post<VoiceTicketResponse>(`/robots/${encodeURIComponent(robotId)}/voice/sessions`, data)
  },
  heartbeat: (
    robotId: string,
    sessionId: string,
    data: { client_id: string; media_state: VoiceMediaState; muted?: boolean }
  ) => {
    return apiClient.post<VoiceHeartbeatResponse>(
      `/robots/${encodeURIComponent(robotId)}/voice/sessions/${encodeURIComponent(sessionId)}/heartbeat`,
      data
    )
  },
  refreshToken: (robotId: string, sessionId: string, data: { client_id: string }) => {
    return apiClient.post<VoiceTicketResponse>(
      `/robots/${encodeURIComponent(robotId)}/voice/sessions/${encodeURIComponent(sessionId)}/token`,
      data
    )
  },
  stopSession: (robotId: string, sessionId: string, clientId?: string, options?: { keepalive?: boolean }) => {
    const headers: Record<string, string> = {}
    if (clientId) {
      headers['X-Voice-Client'] = clientId
    }
    return apiClient.delete<void>(
      `/robots/${encodeURIComponent(robotId)}/voice/sessions/${encodeURIComponent(sessionId)}`,
      undefined,
      {
        headers,
        keepalive: options?.keepalive
      }
    )
  }
}
