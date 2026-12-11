import { request } from '@/service/http'

const url = 'atlas/office'

/** 日程类型：会议 / 出差 / 培训 / 其他 */
export type ScheduleType = '会议' | '出差' | '培训' | '其他'

export interface ScheduleItem {
  id: string
  title: string
  type: ScheduleType | string
  location: string
  owner: string
  attendees: string
  /** YYYY-MM-DD HH:mm */
  start_time: string
  /** YYYY-MM-DD HH:mm */
  end_time: string
}

export type TaskStatus = '待开始' | '进行中' | '待验收' | '已完成'

export interface TaskItem {
  id: string
  title: string
  assignee: string
  creator: string
  /** YYYY-MM-DD HH:mm */
  due_date: string
  priority: '高' | '中' | '低' | string
  status: TaskStatus | string
  progress: number
}

export default {
  /** 日程列表：按天筛 */
  scheduleList: (data?: Recordable) => {
    return request.Post<Service.ResultPage<ScheduleItem>>(`${url}/schedule/list`, data || {})
  },
  /** 新建 / 修改日程 */
  scheduleSave: (data: Recordable) => {
    return request.Post<Service.Result<string>>(`${url}/schedule/save`, data)
  },
  /** 删除日程 */
  scheduleDelete: (id: string) => {
    return request.Post<Service.Result<boolean>>(`${url}/schedule/delete`, { id })
  },
  /** 任务列表：按状态筛 */
  taskList: (data?: Recordable) => {
    return request.Post<Service.ResultPage<TaskItem>>(`${url}/task/list`, data || {})
  },
  /** 新建任务 / 改状态 */
  taskSave: (data: Recordable) => {
    return request.Post<Service.Result<string>>(`${url}/task/save`, data)
  },
  /** 删除任务 */
  taskDelete: (id: string) => {
    return request.Post<Service.Result<boolean>>(`${url}/task/delete`, { id })
  },
}
