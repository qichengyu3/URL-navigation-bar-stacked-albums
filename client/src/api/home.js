import { api } from './index'

export const homeApi = {
  getBootstrap() {
    return api.get('/home/bootstrap')
  }
}
