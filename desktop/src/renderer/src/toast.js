import { reactive } from 'vue'

// 轻量全局 toast，避免引入 UI 组件库
export const toastState = reactive({
  visible: false,
  msg: '',
  type: 'success' // success | error
})

let timer = null

export function toast(msg, type = 'success') {
  toastState.msg = msg
  toastState.type = type
  toastState.visible = true
  clearTimeout(timer)
  timer = setTimeout(() => {
    toastState.visible = false
  }, 2200)
}
