import { api } from './index'

/**
 * 相册（桌面端专属管理能力）：与网站 /api/albums 接口对齐。
 * 返回值形状保持旧版桌面端约定：{ albums } / { album }。
 */
export function getAlbums() {
  return api.get('/albums').then((r) => r.data)
}

export function getAlbum(id) {
  return api.get(`/albums/${id}`).then((r) => r.data)
}

export function createAlbum(data) {
  return api.post('/albums', data).then((r) => r.data)
}

export function updateAlbum(id, data) {
  return api.put(`/albums/${id}`, data).then((r) => r.data)
}

export function deleteAlbum(id) {
  return api.delete(`/albums/${id}`).then((r) => r.data)
}

/** 上传封面（不绑定相册，创建时使用） */
export function uploadCover(file, name = '') {
  const fd = new FormData()
  fd.append('file', file)
  if (name) fd.append('name', name)
  return api.post('/albums/cover', fd).then((r) => r.data)
}

export function uploadPhoto(albumId, file) {
  const fd = new FormData()
  fd.append('file', file)
  return api.post(`/albums/${albumId}/photos`, fd).then((r) => r.data)
}

export function deletePhoto(albumId, photoId) {
  return api.delete(`/albums/${albumId}/photos/${photoId}`).then((r) => r.data)
}

export function updatePhoto(albumId, photoId, data) {
  return api.put(`/albums/${albumId}/photos/${photoId}`, data).then((r) => r.data)
}
