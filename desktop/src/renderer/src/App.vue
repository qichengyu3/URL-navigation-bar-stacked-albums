<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { toastState } from './toast'

const router = useRouter()

onMounted(() => {
  // 托盘 / 全局快捷键（Alt+S）呼出时，跳到「添加网址」
  if (window.desktop && window.desktop.onFocusAdd) {
    window.desktop.onFocusAdd(() => {
      router.push('/admin/add')
    })
  }
})
</script>

<template>
  <router-view />

  <div class="toast" :class="{ show: toastState.visible, error: toastState.type === 'error' }">
    {{ toastState.msg }}
  </div>
</template>
