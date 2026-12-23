import { api } from './index'

/**
 * 专业软件下载 API（独立于网址导航，仅夸克网盘分享链接）
 */
export const softwareApi = {
  /** 前台列表：{ categories, items }；后台传 all: 1 可看到隐藏项（需登录） */
  getList(params = {}) {
    return api.get('/software', { params })
  },

  getById(id) {
    return api.get(`/software/${id}`)
  },

  click(id) {
    return api.post(`/software/${id}/click`)
  },

  create(data) {
    return api.post('/software', data)
  },

  update(id, data) {
    return api.put(`/software/${id}`, data)
  },

  delete(id) {
    return api.delete(`/software/${id}`)
  },

  batchDelete(ids) {
    return api.post('/software/batch-delete', { ids })
  },

  batchSort(items) {
    return api.post('/software/batch-sort', { items })
  },

  /* ---- 分类 ---- */
  createCategory(data) {
    return api.post('/software/categories', data)
  },

  updateCategory(id, data) {
    return api.put(`/software/categories/${id}`, data)
  },

  deleteCategory(id) {
    return api.delete(`/software/categories/${id}`)
  }
}
