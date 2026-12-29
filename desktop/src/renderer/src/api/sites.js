import { api } from './index'

export const siteApi = {
  getAll(params = {}) {
    return api.get('/sites', { params })
  },

  create(data) {
    return api.post('/sites', data)
  },

  update(id, data) {
    return api.put(`/sites/${id}`, data)
  },

  delete(id) {
    return api.delete(`/sites/${id}`)
  },

  batchDelete(ids) {
    return api.post('/sites/batch-delete', { ids })
  },

  batchMove(ids, categoryId, categoryIds) {
    return api.post('/sites/batch-move', { ids, categoryId, categoryIds })
  },

  batchSort(items) {
    return api.post('/sites/batch-sort', { items })
  },

  export(format = 'json') {
    const config = format === 'excel' ? { responseType: 'blob' } : {}
    return api.get(`/sites/export?format=${format}`, config)
  },

  import(data) {
    return api.post('/sites/import', data)
  }
}

export const iconApi = {
  fetch(url) {
    return api.get('/icons', { params: { url } })
  }
}
