<template>
  <router-view v-slot="{ Component }">
    <transition name="page-fade" mode="out-in">
      <component :is="Component" />
    </transition>
  </router-view>
  <!-- 全局音乐播放器：相册列表/详情页显示，路由切换不断播 -->
  <MusicPlayer />
</template>

<script setup>
import MusicPlayer from './components/MusicPlayer.vue'
</script>

<style>
/* 路由切换：快速淡出淡入（纯透明度，避免 transform 影响页面内 fixed 元素） */
.page-fade-enter-active,
.page-fade-leave-active {
  transition: opacity 0.18s ease;
}
.page-fade-leave-active {
  transition-duration: 0.1s;
}
.page-fade-enter-from,
.page-fade-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .page-fade-enter-active,
  .page-fade-leave-active {
    transition: none;
  }
}
</style>
