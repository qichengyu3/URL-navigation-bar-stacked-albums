import { api } from './index'

export const statsApi = {
  /**
   * 访问统计汇总
   * @param {{start:string,end:string,granularity?:string,includeAdmin?:boolean}} params
   */
  getVisits({ start, end, granularity = 'auto', includeAdmin = false }) {
    return api.get('/stats/visits', {
      params: { start, end, granularity, includeAdmin: includeAdmin ? 1 : 0 }
    })
  },

  /** 导出当前时间范围的 Excel 报表 */
  exportVisits({ start, end, includeAdmin = false }) {
    return api.get('/stats/visits/export', {
      params: { start, end, includeAdmin: includeAdmin ? 1 : 0 },
      responseType: 'blob'
    })
  },

  /** 每篇文章在所选范围内的访问量/访客/平均停留/累计访问与全站合计 */
  getArticles({ start, end, includeAdmin = false }) {
    return api.get('/stats/articles', {
      params: { start, end, includeAdmin: includeAdmin ? 1 : 0 }
    })
  },

  /** 站点点击排行，range = today | week | month | quarter | all */
  getClicks(params = {}) {
    return api.get('/stats/clicks', { params })
  },

  /** 访问日志明细（管理员）：start/end、device、keyword、includeAdmin、page、pageSize */
  getLogs(params = {}) {
    return api.get('/stats/logs', { params })
  }
}
