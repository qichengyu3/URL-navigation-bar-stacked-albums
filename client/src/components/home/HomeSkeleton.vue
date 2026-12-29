<template>
  <div class="space-y-5">
    <div class="skeleton-banner">
      <div class="skeleton-hero-row">
        <!-- 左侧：Banner 大图 + 搜索框骨架 -->
        <div class="skeleton-hero-left">
          <div class="skeleton-banner-image"></div>
          <div class="skeleton-search-wrapper">
            <div class="skeleton-search-box"></div>
          </div>
        </div>
        <!-- 右侧：主推按钮 + 新闻/图库两个小按钮骨架 -->
        <div class="skeleton-hero-side">
          <div class="skeleton-hero-btn is-primary">
            <span class="sk-icon"></span>
            <span class="sk-line"></span>
            <span class="sk-line short"></span>
            <span class="sk-cta"></span>
          </div>
          <div class="skeleton-hero-btn">
            <span class="sk-icon"></span>
            <span class="sk-lines"><span class="sk-line"></span><span class="sk-line short"></span></span>
          </div>
          <div class="skeleton-hero-btn">
            <span class="sk-icon"></span>
            <span class="sk-lines"><span class="sk-line"></span><span class="sk-line short"></span></span>
          </div>
        </div>
      </div>
    </div>

    <!-- 最新文章小卡骨架 -->
    <div>
      <div class="skeleton-title"></div>
      <div class="skeleton-mini-grid">
        <div v-for="i in 8" :key="i" class="skeleton-mini-card">
          <div class="skeleton-mini-cover"></div>
          <div class="skeleton-mini-line"></div>
          <div class="skeleton-mini-line is-short"></div>
        </div>
      </div>
    </div>

    <!-- 公告条骨架 -->
    <div class="skeleton-notice"></div>

    <!-- 热门推荐 5 列骨架（仅桌面端） -->
    <div class="skeleton-hot hidden sm:block">
      <div class="skeleton-title"></div>
      <div class="skeleton-hot-grid">
        <div v-for="i in 5" :key="i" class="skeleton-hot-col">
          <div class="skeleton-hot-head"></div>
          <div v-for="j in 5" :key="j" class="skeleton-hot-row">
            <span class="skeleton-hot-dot"></span>
            <span class="skeleton-hot-line"></span>
          </div>
        </div>
      </div>
    </div>

    <div v-for="i in 2" :key="i" class="skeleton-section">
      <div class="skeleton-title"></div>
      <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
        <div v-for="j in 6" :key="j" class="skeleton-card">
          <div class="skeleton-icon"></div>
          <div class="skeleton-text skeleton-text-sm"></div>
          <div class="skeleton-text skeleton-text-xs"></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.skeleton-section {
  animation: fadeIn 0.5s ease;
}

.skeleton-banner {
  position: relative;
  width: 100%;
  margin-bottom: 6px;
}

.skeleton-banner-image {
  width: 100%;
  height: 200px;
  background: linear-gradient(90deg, #e2e8f0 25%, #cbd5e1 50%, #e2e8f0 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: 12px;
}

@media (min-width: 640px) {
  .skeleton-banner-image { height: 300px; }
}

@media (min-width: 768px) {
  .skeleton-banner-image { height: 400px; }
}

@media (min-width: 1024px) {
  .skeleton-banner-image { height: 500px; }
}

.skeleton-search-wrapper {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 95%;
  max-width: 900px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.skeleton-search-box {
  width: 100%;
  height: 48px;
  background: linear-gradient(90deg, rgba(0, 0, 0, 0.2) 25%, rgba(0, 0, 0, 0.3) 50%, rgba(0, 0, 0, 0.2) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: 24px;
}

.skeleton-title {
  width: 120px;
  height: 24px;
  background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: 6px;
  margin-bottom: 16px;
}

.skeleton-card {
  padding: 12px;
  background: #fff;
  border-radius: 12px;
  border: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.skeleton-icon {
  width: 48px;
  height: 48px;
  background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: 12px;
}

.skeleton-text {
  width: 100%;
  height: 12px;
  background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: 4px;
}

.skeleton-text-sm { width: 80%; }
.skeleton-text-xs { width: 60%; height: 10px; }

.skeleton-mini-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

@media (min-width: 640px) {
  .skeleton-mini-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
}

@media (min-width: 768px) {
  .skeleton-mini-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
}

@media (min-width: 1024px) {
  .skeleton-mini-grid { grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; }
}

.skeleton-mini-card {
  border-radius: 10px;
  overflow: hidden;
  background: #fff;
  border: 1px solid #e2e8f0;
  padding-bottom: 8px;
}

.skeleton-mini-cover {
  aspect-ratio: 16 / 9;
  background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

.skeleton-mini-line {
  height: 9px;
  margin: 8px 8px 0;
  border-radius: 4px;
  background: linear-gradient(90deg, #eef2f7 25%, #e2e8f0 50%, #eef2f7 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

.skeleton-mini-line.is-short { width: 55%; }

.skeleton-notice {
  height: 42px;
  border-radius: 10px;
  background: linear-gradient(90deg, #eaf2ff 25%, #f5f9ff 50%, #eaf2ff 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

.skeleton-hero-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 232px;
  gap: 16px;
}

.skeleton-hero-left {
  position: relative;
  min-width: 0;
}

.skeleton-hero-side {
  display: grid;
  grid-template-rows: 1.75fr 1fr 1fr;
  gap: 12px;
}

.skeleton-hero-btn {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  overflow: hidden;
  padding: 14px 16px;
  border-radius: 16px;
  background: linear-gradient(90deg, #e5ecff 25%, #dfe7ff 50%, #e5ecff 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}

.skeleton-hero-btn.is-primary {
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 8px;
  padding: 20px;
  background: linear-gradient(90deg, #dfe3ff 25%, #e8dcff 50%, #dfe3ff 75%);
  background-size: 200% 100%;
}

.sk-icon {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 11px;
  background: rgba(148, 163, 184, 0.35);
}

.is-primary .sk-icon {
  width: 52px;
  height: 52px;
  border-radius: 15px;
  background: rgba(255, 255, 255, 0.55);
}

.sk-line {
  display: block;
  height: 10px;
  width: 72%;
  border-radius: 6px;
  background: rgba(148, 163, 184, 0.32);
}

.sk-line.short { width: 46%; height: 8px; }
.sk-lines { flex: 1; display: flex; flex-direction: column; gap: 6px; min-width: 0; }

.sk-cta {
  width: 88px;
  height: 28px;
  margin-top: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.75);
}

.dark .skeleton-hero-btn {
  background: linear-gradient(90deg, #1e293b 25%, #273449 50%, #1e293b 75%);
  background-size: 200% 100%;
}

.dark .skeleton-hero-btn.is-primary {
  background: linear-gradient(90deg, #312e81 25%, #4c1d95 50%, #312e81 75%);
  background-size: 200% 100%;
}

.dark .sk-icon { background: rgba(148, 163, 184, 0.2); }
.dark .is-primary .sk-icon { background: rgba(255, 255, 255, 0.16); }
.dark .sk-line { background: rgba(148, 163, 184, 0.22); }
.dark .sk-cta { background: rgba(255, 255, 255, 0.18); }

@media (max-width: 639px) {
  .skeleton-hero-row { grid-template-columns: 1fr; gap: 12px; }
  .skeleton-hero-side { display: none; }
}

.skeleton-hot-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

@media (min-width: 1280px) {
  .skeleton-hot-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
}

.skeleton-hot-col {
  border-radius: 14px;
  border: 1px solid rgba(59, 130, 246, 0.18);
  background: #fff;
  padding: 10px;
}

.skeleton-hot-head {
  height: 20px;
  width: 60%;
  margin-bottom: 10px;
  border-radius: 6px;
  background: linear-gradient(90deg, #e8f0fe 25%, #f4f8ff 50%, #e8f0fe 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

.skeleton-hot-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
}

.skeleton-hot-dot {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  flex: none;
  background: linear-gradient(90deg, #eef2f7 25%, #e2e8f0 50%, #eef2f7 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

.skeleton-hot-line {
  flex: 1;
  height: 10px;
  border-radius: 4px;
  background: linear-gradient(90deg, #eef2f7 25%, #e2e8f0 50%, #eef2f7 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

.dark .skeleton-card,
.dark .skeleton-mini-card,
.dark .skeleton-hot-col {
  background: rgba(30, 41, 59, 0.55);
  border-color: rgba(71, 85, 105, 0.5);
}

.dark .skeleton-banner-image,
.dark .skeleton-mini-cover,
.dark .skeleton-mini-line,
.dark .skeleton-title,
.dark .skeleton-icon,
.dark .skeleton-text,
.dark .skeleton-hot-dot,
.dark .skeleton-hot-line,
.dark .skeleton-hot-head {
  background: linear-gradient(90deg, rgba(51, 65, 85, 0.55) 25%, rgba(71, 85, 105, 0.72) 50%, rgba(51, 65, 85, 0.55) 75%);
  background-size: 200% 100%;
}

.dark .skeleton-notice {
  background: linear-gradient(90deg, rgba(30, 58, 138, 0.32) 25%, rgba(37, 99, 235, 0.22) 50%, rgba(30, 58, 138, 0.32) 75%);
  background-size: 200% 100%;
}

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>
