import { api } from './index'

export const settingsApi = {
  getAll() {
    return api.get('/settings')
  },

  save(key, value) {
    return api.post('/settings', { key, value })
  }
}
