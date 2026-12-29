<template>
  <div class="space-y-6">
    <!-- 标题栏 + 快速操作 -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-800">概览</h1>
        <p class="text-sm text-slate-500 mt-1">站点内容、访问数据与运行状态一览</p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span
          v-if="traffic"
          class="realtime-chip"
          title="最近 30 分钟内的访问，可理解为当前正在访问的人数"
        >
          <span class="realtime-dot"></span>
          近 30 分钟 {{ fmt(traffic.realtime.pv30m) }} 次访问 · {{ fmt(traffic.realtime.uv30m) }} 位访客
        </span>
        <router-link to="/admin/sites">
          <el-button type="primary">添加网站</el-button>
        </router-link>
        <router-link to="/admin/categories">
          <el-button>管理分类</el-button>
        </router-link>
        <router-link to="/">
          <el-button>查看前台</el-button>
        </router-link>
      </div>
    </div>

    <!-- 核心指标 -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
        <div class="flex items-center justify-between">
          <div class="min-w-0">
            <p class="text-sm text-slate-500">网站总数</p>
            <p class="text-3xl font-bold text-slate-800 mt-1 tabular-nums">{{ fmt(stats.totalSites) }}</p>
          </div>
          <div class="w-11 h-11 bg-primary-50 rounded-xl flex items-center justify-center flex-shrink-0">
            <svg class="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          </div>
        </div>
        <p class="text-xs text-slate-400 mt-2">
          未分类 <b class="text-slate-600">{{ fmt(health.uncategorized) }}</b> 个 · 无图标 <b class="text-slate-600">{{ fmt(health.noIcon) }}</b> 个
        </p>
      </div>

      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
        <div class="flex items-center justify-between">
          <div class="min-w-0">
            <p class="text-sm text-slate-500">分类总数</p>
            <p class="text-3xl font-bold text-slate-800 mt-1 tabular-nums">{{ fmt(stats.totalCategories) }}</p>
          </div>
          <div class="w-11 h-11 bg-green-50 rounded-xl flex items-center justify-center flex-shrink-0">
            <svg class="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
            </svg>
          </div>
        </div>
        <p class="text-xs text-slate-400 mt-2">
          顶级 <b class="text-slate-600">{{ fmt(health.topCategories) }}</b> 个 · 子分类 <b class="text-slate-600">{{ fmt(health.subCategories) }}</b> 个
        </p>
      </div>

      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
        <div class="flex items-center justify-between">
          <div class="min-w-0">
            <p class="text-sm text-slate-500">累计点击</p>
            <p class="text-3xl font-bold text-slate-800 mt-1 tabular-nums">{{ fmt(stats.totalClicks) }}</p>
          </div>
          <div class="w-11 h-11 bg-purple-50 rounded-xl flex items-center justify-center flex-shrink-0">
            <svg class="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
            </svg>
          </div>
        </div>
        <p class="text-xs text-slate-400 mt-2">
          近 7 天 <b class="text-slate-600">{{ fmt(traffic?.siteClicks?.clicks || 0) }}</b> 次 · 从未点击 <b class="text-slate-600">{{ fmt(health.zeroClick) }}</b> 个
        </p>
      </div>

      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
        <div class="flex items-center justify-between">
          <div class="min-w-0">
            <p class="text-sm text-slate-500">最近更新</p>
            <p class="text-xl font-bold text-slate-800 mt-1.5 tabular-nums">{{ stats.lastUpdated }}</p>
          </div>
          <div class="w-11 h-11 bg-orange-50 rounded-xl flex items-center justify-center flex-shrink-0">
            <svg class="w-5 h-5 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>
        <p class="text-xs text-slate-400 mt-2 truncate" :title="stats.lastUpdatedTitle">
          {{ stats.lastUpdatedTitle }}
        </p>
      </div>
    </div>

    <!-- 访问量 -->
    <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div class="flex items-baseline gap-3">
          <h2 class="text-lg font-semibold text-slate-800">访问量</h2>
          <span class="text-xs text-slate-400">不含管理员自己的访问 · 按北京时间统计</span>
        </div>
        <router-link to="/admin/analytics" class="text-sm text-primary hover:underline">查看完整统计 →</router-link>
      </div>
      <div v-if="trafficError" class="text-sm text-rose-600">{{ trafficError }}</div>
      <div v-else class="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          v-for="card in trafficCards"
          :key="card.label"
          class="rounded-xl border border-slate-100 bg-slate-50/60 p-4"
        >
          <p class="text-sm text-slate-500">{{ card.label }}</p>
          <p class="mt-1 text-2xl font-bold text-slate-800 tabular-nums">
            {{ card.pv }}<span class="text-sm font-normal text-slate-400 ml-1">次访问</span>
          </p>
          <p class="text-xs text-slate-500 mt-1">
            独立访客 {{ card.uv }} 人
            <span v-if="card.change !== null" :class="card.change > 0 ? 'text-emerald-600' : card.change < 0 ? 'text-rose-500' : 'text-slate-400'">
              · 环比 {{ card.change > 0 ? '+' : '' }}{{ card.change }}%
            </span>
            <span v-else-if="card.sub" class="text-slate-400"> · {{ card.sub }}</span>
          </p>
        </div>
      </div>
      <p v-if="!traffic && !trafficError" class="text-sm text-slate-400">正在加载访问数据…</p>
    </div>

    <!-- 每日访问量排行（按天按钮排行） -->
    <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div class="flex flex-wrap items-center gap-3">
          <h2 class="text-lg font-semibold text-slate-800">每日访问量排行</h2>
          <div class="quick-tabs">
            <button
              :class="['quick-tab', rankRange === 7 ? 'quick-tab-active' : '']"
              @click="setRankRange(7)"
            >近 7 天</button>
            <button
              :class="['quick-tab', rankRange === 30 ? 'quick-tab-active' : '']"
              @click="setRankRange(30)"
            >近 30 天</button>
          </div>
        </div>
        <span class="text-xs text-slate-400">按访问量从高到低 · 点击任意一天查看当天访问日志</span>
      </div>

      <div v-if="dailyRanking.length" class="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
        <button
          v-for="(d, idx) in dailyRanking"
          :key="d.key"
          class="rank-day"
          :class="{ 'rank-today': d.key === todayKey, 'rank-top1': idx === 0 }"
          :title="`查看 ${d.key} 的访问日志`"
          @click="openDay(d.key)"
        >
          <div class="flex items-center justify-between mb-2">
            <span class="rank-no" :class="'rank-no-' + (idx + 1)">#{{ idx + 1 }}</span>
            <span v-if="d.key === todayKey" class="rank-live"><span class="realtime-dot"></span>实时</span>
          </div>
          <div class="text-sm font-semibold text-slate-800 tabular-nums">{{ d.label }}</div>
          <div class="text-xs text-slate-400 mb-2">{{ d.week }}</div>
          <div class="flex items-baseline gap-1">
            <span class="text-2xl font-bold text-slate-800 tabular-nums">{{ fmt(d.pv) }}</span>
            <span class="text-xs text-slate-400">次访问</span>
          </div>
          <div class="text-xs text-slate-500 mt-0.5">独立访客 {{ fmt(d.uv) }} 人</div>
          <div class="rank-bar mt-3">
            <div class="rank-bar-fill" :style="{ width: d.percent + '%' }"></div>
          </div>
        </button>
      </div>
      <p v-else-if="!traffic" class="text-sm text-slate-400">正在加载每日访问数据…</p>
      <p v-else class="text-center py-8 text-sm text-slate-400">还没有访问数据</p>
      <p v-if="rankRange === 30 && dailyRanking.length" class="text-xs text-slate-400 mt-3">
        近 30 天共 {{ traffic30Count }} 天，仅显示访问量 TOP 10
      </p>
    </div>

    <!-- 今日点击排行：一排放三个（网站按钮 / 文章 / 专业软件），每天 0 点重新统计 -->
    <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div class="flex flex-wrap items-baseline gap-3">
          <h2 class="text-lg font-semibold text-slate-800">今日点击排行</h2>
          <span class="text-xs text-slate-400">服务器时间 00:00–23:59 · 每天晚上 0 点重新计算</span>
        </div>
        <span class="text-xs text-slate-400">按今日次数从高到低 · Top 10</span>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <!-- 网站按钮 -->
        <div class="rank-col">
          <div class="rank-col-head">
            <div class="flex items-center gap-2 min-w-0">
              <span class="rank-col-dot" style="background:#165dff"></span>
              <h3 class="rank-col-title">网站按钮</h3>
            </div>
            <span class="rank-col-total">今日 {{ fmt(clickData?.totalClicks || 0) }} 次</span>
          </div>
          <div v-if="siteTop.length" class="rank-list">
            <div v-for="(item, index) in siteTop" :key="item.site.id" class="rank-item">
              <div :class="['rank-idx', index === 0 ? 'rank-idx-1' : index === 1 ? 'rank-idx-2' : index === 2 ? 'rank-idx-3' : '']">{{ index + 1 }}</div>
              <div class="rank-ico">
                <img v-if="item.site.icon && !failedIcons.has(item.site.id)" :src="item.site.icon" :alt="item.site.title" class="w-full h-full object-cover" @error="handleIconError(item.site.id)" />
                <svg v-else class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
              </div>
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-slate-800 truncate" :title="item.site.title">{{ item.site.title }}</p>
                <p class="text-xs text-slate-400 truncate">{{ item.site.category?.name || '未分类' }}</p>
              </div>
              <div class="text-right flex-shrink-0">
                <p class="text-sm font-bold text-primary tabular-nums">{{ fmt(item.clicks) }}</p>
                <p class="text-xs text-slate-400">今日点击</p>
              </div>
            </div>
          </div>
          <div v-else-if="!clickTopLoaded" class="rank-empty">正在加载今日点击…</div>
          <div v-else class="rank-empty">今天还没有点击记录</div>
        </div>

        <!-- 文章 -->
        <div class="rank-col lg:border-l lg:border-slate-100 lg:pl-5">
          <div class="rank-col-head">
            <div class="flex items-center gap-2 min-w-0">
              <span class="rank-col-dot" style="background:#10b981"></span>
              <h3 class="rank-col-title">文章</h3>
            </div>
            <span class="rank-col-total">今日 {{ fmt(articleTodayPv) }} 次阅读</span>
          </div>
          <div v-if="articleTop.length" class="rank-list">
            <div v-for="(row, index) in articleTop" :key="row.id" class="rank-item">
              <div :class="['rank-idx', index === 0 ? 'rank-idx-1' : index === 1 ? 'rank-idx-2' : index === 2 ? 'rank-idx-3' : '']">{{ index + 1 }}</div>
              <div class="flex-1 min-w-0">
                <a :href="`/blog/${row.slug}`" target="_blank" rel="noopener" class="text-sm font-medium text-slate-800 hover:text-primary hover:underline block truncate" :title="row.title">{{ row.title }}</a>
                <p class="text-xs text-slate-400 truncate">{{ row.category?.name || '未分类' }}</p>
              </div>
              <div class="text-right flex-shrink-0">
                <p class="text-sm font-bold text-emerald-600 tabular-nums">{{ fmt(row.pv) }}</p>
                <p class="text-xs text-slate-400">今日阅读</p>
              </div>
            </div>
          </div>
          <div v-else-if="!todayExtraLoaded" class="rank-empty">正在加载今日文章…</div>
          <div v-else class="rank-empty">今天还没有文章被阅读</div>
        </div>

        <!-- 专业软件 -->
        <div class="rank-col lg:border-l lg:border-slate-100 lg:pl-5">
          <div class="rank-col-head">
            <div class="flex items-center gap-2 min-w-0">
              <span class="rank-col-dot" style="background:#8b5cf6"></span>
              <h3 class="rank-col-title">专业软件</h3>
            </div>
            <span class="rank-col-total">今日 {{ fmt(softwareTodayClicks) }} 次点击</span>
          </div>
          <div v-if="softwareTop.length" class="rank-list">
            <div v-for="(row, index) in softwareTop" :key="row.software.id" class="rank-item">
              <div :class="['rank-idx', index === 0 ? 'rank-idx-1' : index === 1 ? 'rank-idx-2' : index === 2 ? 'rank-idx-3' : '']">{{ index + 1 }}</div>
              <div class="rank-ico">
                <img v-if="row.software.icon && !failedSoftIcons.has(row.software.id)" :src="row.software.icon" :alt="row.software.name" class="w-full h-full object-contain" @error="handleSoftIconError(row.software.id)" />
                <span v-else class="text-xs font-bold text-white rounded-lg w-full h-full flex items-center justify-center" style="background:linear-gradient(135deg,#3b82f6,#6366f1)">{{ initialOf(row.software.name) }}</span>
              </div>
              <div class="flex-1 min-w-0">
                <a :href="`/software/${row.software.id}`" target="_blank" rel="noopener" class="text-sm font-medium text-slate-800 hover:text-primary hover:underline block truncate" :title="row.software.name">{{ row.software.name }}</a>
                <p class="text-xs text-slate-400 truncate">{{ row.software.category?.name || '未分类' }}</p>
              </div>
              <div class="text-right flex-shrink-0">
                <p class="text-sm font-bold text-violet-600 tabular-nums">{{ fmt(row.clicks) }}</p>
                <p class="text-xs text-slate-400">今日点击</p>
              </div>
            </div>
          </div>
          <div v-else-if="!todayExtraLoaded" class="rank-empty">正在加载今日软件…</div>
          <div v-else class="rank-empty">今天还没有软件被点击</div>
        </div>
      </div>
    </div>

    <!-- 近 7 天访问趋势 + 访问时段分布 -->
    <div class="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <div class="xl:col-span-8 min-w-0">
        <!-- 近 7 天访问趋势 -->
        <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="text-lg font-semibold text-slate-800">近 7 天访问趋势</h2>
            <div class="flex items-center gap-4">
              <span class="legend-item"><span class="legend-line" style="background:#165dff"></span>访问量 PV</span>
              <span class="legend-item"><span class="legend-dash"></span>独立访客 UV</span>
            </div>
          </div>
          <TrendChart v-if="traffic" :points="traffic.trend.buckets" />
          <div v-else-if="trafficError" class="h-[280px] flex items-center justify-center text-sm text-slate-400">
            {{ trafficError }}
          </div>
          <div v-else class="h-[280px] flex items-center justify-center text-sm text-slate-400">正在加载趋势…</div>
        </div>
      </div>

      <!-- 近 7 天访问时段 -->
      <div class="xl:col-span-4 bg-white rounded-xl p-5 shadow-sm border border-slate-100 min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 class="text-lg font-semibold text-slate-800">访问时段分布</h2>
          <span class="text-xs text-slate-400">近 7 天各小时访问量</span>
        </div>
        <div v-if="traffic" class="flex items-end gap-[3px] h-32">
          <div
            v-for="h in traffic.hourly"
            :key="h.hour"
            class="flex-1 flex flex-col items-center justify-end h-full group"
            :title="`${String(h.hour).padStart(2, '0')}:00 · ${h.pv} 次访问 · ${h.uv} 位访客`"
          >
            <div
              class="w-full rounded-t transition-all duration-300"
              :style="{
                height: `${hourlyHeight(h.pv)}%`,
                background: h.pv > 0 ? 'linear-gradient(180deg, #165dff, rgba(64,128,255,0.45))' : 'rgba(148,163,184,0.12)'
              }"
            ></div>
          </div>
        </div>
        <div v-if="traffic" class="flex justify-between text-[11px] text-slate-400 mt-1.5 tabular-nums">
          <span>0 点</span><span>6 点</span><span>12 点</span><span>18 点</span><span>23 点</span>
        </div>
        <p v-if="traffic && maxHourlyPv === 0" class="text-xs text-slate-400 mt-2">近 7 天还没有访问记录</p>
      </div>
    </div>

    <!-- 分类分布 / 访问来源 / 访客环境 -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100 min-w-0">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-lg font-semibold text-slate-800">分类站点分布</h2>
          <router-link to="/admin/categories" class="text-xs text-primary hover:underline">管理 →</router-link>
        </div>
        <div class="space-y-3">
          <div v-for="cat in categoryDist" :key="cat.id" class="bar-row">
            <div class="flex items-center justify-between gap-3 text-sm">
              <span class="truncate text-slate-700" :title="cat.name">
                {{ cat.name }}
                <span class="text-xs text-slate-400">{{ cat.isSub ? '子' : '顶级' }}</span>
              </span>
              <span class="flex-none text-slate-800 font-semibold tabular-nums">
                {{ fmt(cat.count) }}
                <span class="text-xs font-normal text-slate-400">{{ cat.share }}%</span>
              </span>
            </div>
            <div class="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                class="h-full rounded-full transition-all duration-500"
                :style="{ width: `${cat.share}%`, background: 'linear-gradient(90deg, #165dff, #4080ff)' }"
              ></div>
            </div>
          </div>
          <div v-if="!categoryDist.length" class="text-center py-8 text-sm text-slate-400">还没有分类</div>
        </div>
      </div>

      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100 min-w-0">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-lg font-semibold text-slate-800">访问来源</h2>
          <span class="text-xs text-slate-400">近 7 天</span>
        </div>
        <BarList :items="referrerTypeItems" color="#165dff" empty-text="近 7 天还没有访问记录" />
        <div v-if="referrerHostItems.length" class="mt-4 pt-3 border-t border-slate-100">
          <p class="text-xs text-slate-400 mb-2">来源站点</p>
          <div class="space-y-1.5">
            <div v-for="host in referrerHostItems" :key="host.name" class="flex items-center justify-between gap-3 text-sm">
              <span class="truncate text-slate-600" :title="host.name">{{ host.name }}</span>
              <span class="flex-none text-slate-700 tabular-nums">{{ fmt(host.pv) }} 次</span>
            </div>
          </div>
        </div>
        <div v-if="pageItems.length" class="mt-4 pt-3 border-t border-slate-100">
          <p class="text-xs text-slate-400 mb-2">热门页面</p>
          <div class="space-y-1.5">
            <div v-for="page in pageItems" :key="page.name" class="flex items-center justify-between gap-3 text-sm">
              <span class="truncate text-slate-600" :title="page.name">{{ page.name }}</span>
              <span class="flex-none text-slate-700 tabular-nums">{{ fmt(page.pv) }} 次</span>
            </div>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100 min-w-0">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-lg font-semibold text-slate-800">访客环境</h2>
          <span class="text-xs text-slate-400">近 7 天</span>
        </div>
        <BarList :items="deviceItems" color="#00b42a" empty-text="近 7 天还没有访问记录" />
        <div v-if="browserItems.length" class="mt-4 pt-3 border-t border-slate-100">
          <p class="text-xs text-slate-400 mb-2">浏览器</p>
          <div class="flex flex-wrap gap-2">
            <span
              v-for="b in browserItems"
              :key="b.name"
              class="px-2.5 py-1 rounded-full text-xs bg-slate-100 text-slate-600 tabular-nums"
            >{{ b.name }} {{ b.share }}%</span>
          </div>
        </div>
        <div v-if="platformItems.length" class="mt-3">
          <p class="text-xs text-slate-400 mb-2">操作系统</p>
          <div class="flex flex-wrap gap-2">
            <span
              v-for="p in platformItems"
              :key="p.name"
              class="px-2.5 py-1 rounded-full text-xs bg-slate-100 text-slate-600 tabular-nums"
            >{{ p.name }} {{ p.share }}%</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 最近更新 / 站点健康 / 数据备份 -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100 min-w-0">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-lg font-semibold text-slate-800">最近更新的网站</h2>
          <router-link to="/admin/sites" class="text-xs text-primary hover:underline">全部 →</router-link>
        </div>
        <div class="space-y-2">
          <div v-for="site in recentSites" :key="site.id" class="flex items-center gap-3 p-1.5 rounded-lg hover:bg-slate-50 transition-colors">
            <div class="w-7 h-7 rounded-lg bg-slate-100 flex-shrink-0 overflow-hidden">
              <img
                v-if="site.icon && !failedIcons.has(site.id)"
                :src="site.icon"
                :alt="site.title"
                class="w-full h-full object-cover"
                @error="handleIconError(site.id)"
              />
              <svg v-else class="w-3.5 h-3.5 text-slate-400 mx-auto mt-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm text-slate-700 truncate" :title="site.title">{{ site.title }}</p>
              <p class="text-xs text-slate-400 truncate">{{ site.category?.name || '未分类' }}</p>
            </div>
            <span class="text-xs text-slate-400 flex-shrink-0 tabular-nums">{{ fmtShortDateTime(site.updatedAt) }}</span>
          </div>
          <div v-if="!recentSites.length" class="text-center py-8 text-sm text-slate-400">还没有网站</div>
        </div>
      </div>

      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100 min-w-0">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-lg font-semibold text-slate-800">站点健康</h2>
          <span class="text-xs text-slate-400">内容完整度</span>
        </div>
        <div class="space-y-2.5">
          <div
            v-for="item in healthItems"
            :key="item.label"
            class="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50/60 border border-slate-100"
          >
            <span :class="['w-2 h-2 rounded-full flex-shrink-0', item.count > 0 ? 'bg-amber-400' : 'bg-emerald-400']"></span>
            <div class="flex-1 min-w-0">
              <p class="text-sm text-slate-700">{{ item.label }}</p>
              <p class="text-xs text-slate-400 truncate">{{ item.hint }}</p>
            </div>
            <span class="text-sm font-semibold tabular-nums" :class="item.count > 0 ? 'text-amber-500' : 'text-emerald-500'">
              {{ fmt(item.count) }}
            </span>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl p-5 shadow-sm border border-slate-100 min-w-0">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-lg font-semibold text-slate-800">数据备份</h2>
          <router-link to="/admin/settings" class="text-xs text-primary hover:underline">管理 →</router-link>
        </div>
        <div v-if="backupError" class="text-sm text-rose-600">{{ backupError }}</div>
        <template v-else>
          <div class="grid grid-cols-2 gap-3">
            <div class="rounded-lg bg-slate-50/60 border border-slate-100 p-3">
              <p class="text-xs text-slate-400">备份份数</p>
              <p class="text-xl font-bold text-slate-800 mt-0.5 tabular-nums">
                {{ backups.length }}<span class="text-xs font-normal text-slate-400"> / {{ maxBackups }}</span>
              </p>
            </div>
            <div class="rounded-lg bg-slate-50/60 border border-slate-100 p-3">
              <p class="text-xs text-slate-400">占用空间</p>
              <p class="text-xl font-bold text-slate-800 mt-0.5 tabular-nums">{{ backupSize }}</p>
            </div>
          </div>
          <div class="mt-3 space-y-1.5">
            <div v-for="item in backups.slice(0, 4)" :key="item.filename" class="flex items-center justify-between gap-3 text-sm">
              <span class="truncate text-slate-600" :title="item.filename">{{ item.label || item.filename }}</span>
              <span class="flex-none text-xs text-slate-400 tabular-nums">{{ fmtShortDateTime(item.createdAt) }}</span>
            </div>
            <p v-if="!backups.length" class="text-sm text-slate-400 pt-2">
              还没有备份，到「系统设置 → 数据备份」创建第一份
            </p>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { categoryApi } from '../api/categories'
import { siteApi } from '../api/sites'
import { statsApi } from '../api/stats'
import { backupApi } from '../api/backup'
import { fmt, fmtShortDateTime } from '../utils/format'
import { toDayKey, weekdayLabel } from '../utils/date'
import TrendChart from '../components/charts/TrendChart.vue'
import BarList from '../components/charts/BarList.vue'

const router = useRouter()
const DEVICE_NAME = { desktop: '电脑端', mobile: '手机端', tablet: '平板' }

const stats = ref({
  totalSites: 0,
  totalCategories: 0,
  totalClicks: 0,
  lastUpdated: '-',
  lastUpdatedTitle: '还没有网站'
})

const allSites = ref([])
const categories = ref([])

// 概览页的访问量卡片：今日 / 本周 / 本月 / 累计（不含管理员自己的访问）
const traffic = ref(null)
const trafficError = ref('')
const trafficCards = computed(() => {
  if (!traffic.value) return []
  const pick = (key) => traffic.value.periods.find((p) => p.key === key)
  const card = (key) => {
    const p = pick(key)
    return p
      ? { label: p.label, pv: p.pv, uv: p.uv, change: p.compare.pvChange, sub: '' }
      : { label: key, pv: 0, uv: 0, change: null, sub: '' }
  }
  const all = traffic.value.allTime
  return [
    ...['today', 'week', 'month'].map(card),
    { label: '累计', pv: all.pv, uv: all.uv, change: null, sub: all.firstDay ? `自 ${all.firstDay} 起` : '尚未开始统计' }
  ]
})

const maxHourlyPv = computed(() => Math.max(1, ...(traffic.value?.hourly || []).map((h) => h.pv)))
function hourlyHeight(pv) {
  if (!pv) return 2
  return Math.max(4, Math.round((pv / maxHourlyPv.value) * 100))
}

/* ---------- 每日访问量排行（按天按钮排行） ---------- */
const rankRange = ref(7) // 7 | 30
const traffic30 = ref(null)
// 今日点击排行：服务端按统计时区（北京时间）当天 00:00–23:59 统计，每天 0 点自动重置
const clickData = ref(null)
const clickTopLoaded = ref(false)

// 用 ref 而不是 computed：页面开着跨过零点时，定时刷新会同步更新「今天」，
// 避免今日排行榜一直停留在昨天。（computed 里 new Date() 没有响应式依赖，只会算一次）
const todayKey = ref(toDayKey(new Date()))

/** 把每日趋势桶按访问量从高到低排成按钮卡片数据 */
function toRankCards(buckets) {
  if (!Array.isArray(buckets)) return []
  const sorted = [...buckets].sort((a, b) => b.pv - a.pv || (a.key < b.key ? 1 : -1))
  const max = Math.max(1, ...sorted.map((b) => b.pv))
  return sorted.map((b) => ({
    key: b.key,
    label: `${Number(b.key.slice(5, 7))}/${Number(b.key.slice(8))}`,
    week: weekdayLabel(b.key),
    pv: b.pv || 0,
    uv: b.uv || 0,
    percent: b.pv ? Math.max(4, Math.round((b.pv / max) * 100)) : 0
  }))
}

const dailyRanking = computed(() => {
  const buckets = rankRange.value === 30 ? traffic30.value?.trend?.buckets : traffic.value?.trend?.buckets
  const all = toRankCards(buckets)
  return rankRange.value === 30 ? all.slice(0, 10) : all
})
const traffic30Count = computed(() => traffic30.value?.trend?.buckets?.length || 0)

const clickTop = computed(() => (clickData.value?.topSites || []).slice(0, 10))
const siteTop = clickTop

/* ---------- 今日排行：文章 / 专业软件（与网站按钮同一天口径，每天 0 点自动重置） ---------- */
const todayVisits = ref(null)
const todayArticles = ref(null)
const todayExtraLoaded = ref(false)

async function fetchTodayRanks() {
  const t = todayKey.value
  const [v, a] = await Promise.allSettled([
    statsApi.getVisits({ start: t, end: t, granularity: 'day' }),
    statsApi.getArticles({ start: t, end: t })
  ])
  if (v.status === 'fulfilled') todayVisits.value = v.value.data
  if (a.status === 'fulfilled') todayArticles.value = a.value.data
  todayExtraLoaded.value = true
}

const softwareTop = computed(() => (todayVisits.value?.softwareClicks?.topSoftware || []).slice(0, 10))
const softwareTodayClicks = computed(() => todayVisits.value?.softwareClicks?.clicks || 0)
const articleTop = computed(() =>
  [...(todayArticles.value?.articles || [])]
    .filter((a) => (a.pv || 0) > 0)
    .sort((a, b) => b.pv - a.pv)
    .slice(0, 10)
)
const articleTodayPv = computed(() => todayArticles.value?.summary?.articlePv || 0)

const failedSoftIcons = ref(new Set())
function handleSoftIconError(id) {
  failedSoftIcons.value.add(id)
}
function initialOf(name) {
  const t = (name || '').trim()
  return t ? Array.from(t)[0].toUpperCase() : '?'
}

async function fetchTraffic30() {
  if (traffic30.value) return
  try {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29)
    const res = await statsApi.getVisits({ start: toDayKey(start), end: toDayKey(today), granularity: 'day' })
    traffic30.value = res.data
  } catch (err) {
    console.error('Failed to fetch 30-day traffic:', err)
  }
}

function setRankRange(n) {
  rankRange.value = n
  if (n === 30) fetchTraffic30()
}

async function fetchTodayClicks() {
  try {
    const res = await statsApi.getClicks({ range: 'today' })
    clickData.value = res.data
  } catch (err) {
    console.error('Failed to fetch today clicks:', err)
  } finally {
    clickTopLoaded.value = true
  }
}

/** 点击某一天的排行按钮 → 打开当天的访问日志 */
function openDay(key) {
  router.push({ path: '/admin/logs', query: { start: key, end: key } })
}

// 首页“实时”刷新：每 60 秒刷新访问量与今日点击
let dashboardTimer = null

const referrerTypeItems = computed(() =>
  (traffic.value?.dimensions.referrerType || []).map((r) => ({ ...r, key: r.key || r.name }))
)
const referrerHostItems = computed(() =>
  (traffic.value?.dimensions.referrerHost || []).slice(0, 5).map((r) => ({
    name: r.name || '直接访问',
    pv: r.pv
  }))
)
const deviceItems = computed(() =>
  (traffic.value?.dimensions.device || []).map((d) => ({ ...d, key: d.name, name: DEVICE_NAME[d.name] || d.name }))
)
const browserItems = computed(() => (traffic.value?.dimensions.browser || []).slice(0, 4))
const platformItems = computed(() => (traffic.value?.dimensions.platform || []).slice(0, 4))
const pageItems = computed(() =>
  (traffic.value?.dimensions.page || []).slice(0, 5).map((p) => ({ name: p.name || '/', pv: p.pv }))
)

// 分类站点数排行（取站点数最多的 8 个）
const categoryDist = computed(() => {
  const total = allSites.value.length || 1
  return categories.value
    .map((c) => ({
      id: c.id,
      name: c.name,
      count: c._count?.sites || 0,
      isSub: !!c.parentId,
      share: Math.round(((c._count?.sites || 0) / total) * 1000) / 10
    }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
})

const recentSites = computed(() =>
  [...allSites.value]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 6)
)

// 内容完整度：缺分类 / 缺图标 / 缺简介 / 从未点击
const health = computed(() => {
  const sites = allSites.value
  return {
    uncategorized: sites.filter((s) => !s.categoryId).length,
    noIcon: sites.filter((s) => !s.icon).length,
    noDesc: sites.filter((s) => !s.description).length,
    zeroClick: sites.filter((s) => !s.clickCount).length,
    topCategories: categories.value.filter((c) => !c.parentId).length,
    subCategories: categories.value.filter((c) => c.parentId).length
  }
})

const healthItems = computed(() => [
  { label: '未归类网站', count: health.value.uncategorized, hint: '没有归到任何分类下' },
  { label: '缺少图标', count: health.value.noIcon, hint: '前台会显示默认占位图标' },
  { label: '缺少简介', count: health.value.noDesc, hint: '搜索和卡片上不会有描述文字' },
  { label: '从未被点击', count: health.value.zeroClick, hint: '可以检查是否还需要保留' }
])

// 备份
const backups = ref([])
const maxBackups = ref(10)
const backupError = ref('')
const backupSize = computed(() => {
  const bytes = backups.value.reduce((sum, b) => sum + (b.size || 0), 0)
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
})

async function fetchTraffic() {
  trafficError.value = ''
  try {
    // 概览只需要汇总数字，范围取近 7 天以减小查询量
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const weekAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6)
    const res = await statsApi.getVisits({ start: toDayKey(weekAgo), end: toDayKey(today) })
    traffic.value = res.data
  } catch (err) {
    trafficError.value = '访问数据加载失败，请稍后刷新或到「访问统计」页查看'
  }
}

async function fetchBackups() {
  try {
    const res = await backupApi.list()
    backups.value = res.data.backups || []
    maxBackups.value = res.data.maxBackups || 10
  } catch (err) {
    backupError.value = '备份信息加载失败'
  }
}

// 图标加载失败时回落到占位图形，避免出现一片碎图
const failedIcons = ref(new Set())
function handleIconError(id) {
  failedIcons.value.add(id)
}

async function fetchStats() {
  try {
    const [catRes, sitesRes] = await Promise.all([
      categoryApi.getAll(),
      siteApi.getAll({ all: 1 })
    ])

    categories.value = catRes.data
    allSites.value = sitesRes.data
    stats.value.totalCategories = catRes.data.length
    stats.value.totalSites = sitesRes.data.length
    stats.value.totalClicks = sitesRes.data.reduce((sum, s) => sum + (s.clickCount || 0), 0)

    if (sitesRes.data.length > 0) {
      const latest = [...sitesRes.data].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0]
      const date = new Date(latest.updatedAt)
      stats.value.lastUpdated = `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
      stats.value.lastUpdatedTitle = latest.title
    }
  } catch (err) {
    console.error('Failed to fetch stats:', err)
  }
}

onMounted(() => {
  // 首屏各接口互不依赖，全部并行发起（原来 await fetchStats 后才发访问量/点击/备份请求）
  fetchStats()
  fetchTraffic()
  fetchTodayClicks()
  fetchTodayRanks()
  fetchBackups()
  dashboardTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      todayKey.value = toDayKey(new Date())
      fetchTraffic()
      fetchTodayClicks()
      fetchTodayRanks()
    }
  }, 60000)
})

onUnmounted(() => {
  if (dashboardTimer) clearInterval(dashboardTimer)
  dashboardTimer = null
})
</script>

<style scoped>
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #4e5969;
}
.legend-line { width: 18px; height: 3px; border-radius: 2px; }
.legend-dash { width: 18px; height: 0; border-top: 3px dashed #00b42a; }

/* 每日访问量排行按钮（Arco 浅色卡片） */
.rank-day {
  position: relative;
  text-align: left;
  padding: 14px;
  border-radius: 8px;
  border: 1px solid #e5e6eb;
  background: #ffffff;
  cursor: pointer;
  transition: all 0.2s ease;
}
.rank-day:hover {
  border-color: #94bfff;
  background: #f7faff;
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(22, 93, 255, 0.1);
}
.rank-today {
  border-color: #165dff;
  background: linear-gradient(180deg, #f2f7ff, #ffffff);
}
.rank-top1 { border-color: #ffd8a8; }
.rank-no {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  font-size: 11px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  background: #f2f3f5;
  color: #4e5969;
  flex-shrink: 0;
}
.rank-no-1 { background: #fff3e8; color: #ff7d00; }
.rank-no-2 { background: #f2f3f5; color: #4e5969; }
.rank-no-3 { background: #fff7e8; color: #d25f00; }
.rank-live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #00b42a;
  font-weight: 600;
}
.rank-bar { height: 5px; border-radius: 999px; background: #f2f3f5; overflow: hidden; }
.rank-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #165dff, #4080ff);
  transition: width 0.5s ease;
}
.rank-today .rank-bar-fill { background: linear-gradient(90deg, #00b42a, #165dff); }

/* 今日点击排行：一排放三个 */
.rank-col { min-width: 0; }
.rank-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 10px;
  margin-bottom: 6px;
  border-bottom: 1px solid #f1f5f9;
}
.rank-col-dot { width: 8px; height: 8px; border-radius: 999px; flex: none; }
.rank-col-title { font-size: 14px; font-weight: 600; color: #1e293b; }
.rank-col-total { font-size: 12px; color: #94a3b8; white-space: nowrap; }
.rank-list { display: flex; flex-direction: column; gap: 2px; }
.rank-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 6px;
  border-radius: 8px;
  transition: background 0.15s;
}
.rank-item:hover { background: #f8fafc; }
.rank-idx {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
  background: #f1f5f9;
  color: #64748b;
  font-variant-numeric: tabular-nums;
}
.rank-idx-1 { background: #facc15; color: #fff; }
.rank-idx-2 { background: #cbd5e1; color: #fff; }
.rank-idx-3 { background: #fb923c; color: #fff; }
.rank-ico {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: #f1f5f9;
  flex-shrink: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.rank-empty {
  padding: 32px 8px;
  text-align: center;
  font-size: 13px;
  color: #94a3b8;
}
</style>

