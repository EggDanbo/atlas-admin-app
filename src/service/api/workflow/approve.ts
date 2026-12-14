import { request } from '@/service/http'

const url = 'workflow/approve'

export default {
  /**
   * 获取分页列表
   * @param data 请求数据
   */
  search: (data?: Recordable) => {
    return request.Post<Service.ResultPage<Recordable>>(`${url}/search`, data || {})
  },
  /**
   * 单据详情（含审批流节点）
   * @param id 单据 id
   */
  get: (id: string) => {
    return request.Get<Service.Result<Recordable>>(`${url}/get`, { params: { id } })
  },
  /**
   * 审批/退回
   * @param data 请求数据
   */
  process: (data: Recordable) => {
    return request.Post<Service.Result<string>>(`${url}/process`, data)
  },
  /**
   * 补充退回原因
   *
   * 退回时没写原因的单据，后续补一条，不改单据状态
   */
  supplement: (data: Recordable) => {
    return request.Post<Service.Result<string>>(`${url}/supplement`, data)
  },
  /**
   * 一键审批
   * @param data 请求数据
   */
  confirm: (data?: Recordable) => {
    return request.Post<Service.Response>(`${url}/confirm`, data || {})
  },
  /**
   * 取消审批
   * @param data 请求数据
   */
  cancel: (data: Recordable) => {
    return request.Post<Service.Response>(`${url}/cancel`, data)
  },
  /**
   * 撤回
   * @param data 请求数据
   */
  revoke: (data?: Recordable) => {
    return request.Post<Service.Response>(`${url}/revoke`, data || {})
  },
  /**
   * 作废
   * @param data 请求数据
   */
  invalid: (data?: Recordable) => {
    return request.Post<Service.Response>(`${url}/invalid`, data || {})
  },
  /**
   * 导出Excel
   * @param data 请求数据
   */
  export: (data: Service.SearchCondition) => {
    return request.Post<Service.Result<string>>(`${url}/export`, data, { timeout: 1000 * 60 * 2 })
  },
  /**
   * 打印
   * @param data 请求数据
   */
  print: (data: Service.SearchCondition) => {
    return request.Post<Service.Result<string>>(`${url}/print`, data, { timeout: 1000 * 60 * 2 })
  },
}
