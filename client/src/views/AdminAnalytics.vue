<template>
  <div class="space-y-6">
    <!-- 标题栏 -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-800">访问统计</h1>
        <p class="text-sm text-slate-500 mt-1">统计时区 {{ stats?.timezone || 'Asia/Shanghai' }}（按北京时间划分每天、每周、每月）</p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span v-if="stats" class="realtime-chip" title="最近 30 分钟内的访问，可理解为当前正在访问的人数">
          <span class="realtime-dot"></span>
          近 30 分钟：{{ fmt(stats.realtime.pv30m) }} 次访问 · {{ fmt(stats.realtime.uv30m) }} 位访客
        </span>
        <label class="flex items-center gap-2 text-sm text-slate-600">
          <el-switch v-model="includeAdmin" size="small" />
          包含管理员访问
        </label>
        <el-button type="primary" :loading="exporting" @click="handleExport">导出 Excel 报表</el-button>
      </div>
    </div>

    <!-- 时间范围 -->
    <div class="bg-white rounded-xl p-4 shadow-sm border border-slate-100 flex flex-wrap items-center gap-3">
      <div class="quick-tabs">
        <button
          v-for="q in QUICK_RANGES"
          :key="q.key"
          :class="['quick-tab', activeQuick === q.key ? 'quick-tab-active' : '']"
          @click="selectQuick(q.key)"
        >{{ q.label }}</button>
      </div>
      <div class="flex items-center gap-2 text-sm text-slate-600">
        <el-date-picker
          popper-class="admin-tech"
          v-model="customRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          :clearable="false"
          :disabled-date="isFutureDate"
          class="!w-[280px]"
          @change="onCustomRange"
        />
      </div>
      <div class="text-sm text-slate-500 ml-auto">
        统计 <b class="text-slate-700">{{ range.start }}</b> 至 <b class="text-slate-700">{{ range.end }}</b>，共 <b class="text-slate-700">{{ rangeDays }}</b> 天
      </div>
    </div>

    <div v-if="loading && !stats" class="py-24 text-center text-slate-400">正在加载统计数据…</div>
    <div v-else-if="error" class="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-600">{{ error }}</div>

    <template v-else-if="stats">
      <!-- 还没有任何数据时的提示 -->
      <div v-if="!stats.allTime.firstDay" class="notice">
        <b>已经开始统计。</b>前台每打开一个页面就会记录一次访问。现在还没有访问记录，打开一次
        <router-link to="/" class="text-primary underline">前台首页</router-link>
        后回来刷新即可看到数据。
      </div>
      <div v-else-if="range.end < stats.allTime.firstDay" class="notice notice-warn">
        <b>所选时间范围内没有数据。</b>访问统计从 <b>{{ stats.allTime.firstDay }}</b> 开始记录，请把结束日期调到这天之后。
      </div>
      <div v-else-if="stats.summary.pv === 0" class="notice notice-warn">
        <b>所选时间范围内没有访问。</b>可以切换到其他时间段，或确认「包含管理员访问」开关。
      </div>

      <!-- 核心指标（所选时间范围） -->
      <div class="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
        <div v-for="card in kpiCards" :key="card.label" class="kpi-card">
          <p class="text-sm text-slate-500">{{ card.label }}</p>
          <p class="text-3xl font-bold text-slate-800 mt-1 tabular-nums">{{ fmt(card.value) }}</p>
          <p class="text-xs mt-1.5 h-4 flex items-center">
            <ChangeBadge v-if="card.change !== undefined" :value="card.change" :label="card.compareLabel" />
            <span v-else class="text-slate-400">{{ card.sub }}</span>
          </p>
        </div>
      </div>

      <!-- 文章访问统计（每篇文章 + 全站合计） -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
        <div class="px-6 pt-5 pb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-slate-800">文章访问统计</h2>
            <p class="text-xs text-slate-400 mt-0.5">
              {{ range.start }} 至 {{ range.end }} · 每篇文章的访问量、访客数与平均停留，按期间访问量从高到低排序
            </p>
          </div>
          <router-link to="/admin/blog" class="text-sm text-primary hover:underline">管理文章</router-link>
        </div>

        <div v-if="articleStats" class="px-6 pb-5 grid grid-cols-2 xl:grid-cols-4 gap-3">
          <div class="art-sum art-sum-main">
            <span class="art-sum-label">全站总访问</span>
            <div class="art-sum-value">{{ fmt(articleStats.summary.totalPv) }}<small>次</small></div>
            <span class="art-sum-sub">{{ fmt(articleStats.summary.totalUv) }} 位访客 · 所有前台页面</span>
          </div>
          <div class="art-sum">
            <span class="art-sum-label">文章访问合计</span>
            <div class="art-sum-value text-blue-600">{{ fmt(articleStats.summary.articlePv) }}<small>次</small></div>
            <span class="art-sum-sub">占全站 {{ articleStats.summary.articleShare }}% · {{ fmt(articleStats.summary.articleUv) }} 位访客</span>
          </div>
          <div class="art-sum">
            <span class="art-sum-label">其他页面访问</span>
            <div class="art-sum-value">{{ fmt(articleStats.summary.otherPv) }}<small>次</small></div>
            <span class="art-sum-sub">首页、博客列表、相册等</span>
          </div>
          <div class="art-sum">
            <span class="art-sum-label">有访问的文章</span>
            <div class="art-sum-value">{{ articleStats.summary.visitedCount }}<small>/ {{ articleStats.summary.postCount }} 篇</small></div>
            <span class="art-sum-sub">
              {{ articleStats.summary.visitedCount ? `平均每篇 ${fmt1(articleStats.summary.articlePv / articleStats.summary.visitedCount)} 次` : '所选范围内暂无文章访问' }}
            </span>
          </div>
        </div>

        <div v-if="articleStats" class="overflow-x-auto border-t border-slate-100">
          <table class="w-full text-sm art-table">
            <thead>
              <tr>
                <th class="th-left w-14">排名</th>
                <th class="th-left">文章</th>
                <th class="th-right">期间访问 PV</th>
                <th class="th-right">独立访客 UV</th>
                <th class="th-right">平均停留</th>
                <th class="th-right">累计访问</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in articleRows" :key="row.id" :class="row.pv === 0 ? 'art-row-zero' : ''">
                <td class="td">
                  <span v-if="index < 3 && row.pv > 0" class="rank-badge" :class="'rank-' + (index + 1)">{{ index + 1 }}</span>
                  <span v-else class="text-slate-400 tabular-nums">{{ index + 1 }}</span>
                </td>
                <td class="td art-cell">
                  <a :href="`/blog/${row.slug}`" target="_blank" rel="noopener" class="art-title" :title="row.title">{{ row.title }}</a>
                  <div class="art-meta">
                    <span v-if="row.pinned" class="mini-tag mini-tag-pin">置顶</span>
                    <span v-if="row.category" class="mini-tag" :style="catTagStyle(row.category.color)">{{ row.category.name }}</span>
                    <span>发布于 {{ fmtDate(row.publishedAt) }}</span>
                    <span class="text-slate-300">·</span>
                    <span class="font-mono text-slate-400">/blog/{{ row.slug }}</span>
                  </div>
                </td>
                <td class="td-right">
                  <div class="font-semibold text-slate-800 tabular-nums text-base">{{ fmt(row.pv) }}</div>
                  <div class="pv-bar" :title="`占全站访问 ${articleStats.summary.totalPv ? ((row.pv / articleStats.summary.totalPv) * 100).toFixed(1) : '0.0'}%`">
                    <div class="pv-bar-inner" :style="{ width: pvBarWidth(row.pv) + '%' }"></div>
                  </div>
                </td>
                <td class="td-right tabular-nums text-slate-700">{{ fmt(row.uv) }}</td>
                <td class="td-right tabular-nums text-slate-600">{{ fmtDuration(row.avgDurationMs) }}</td>
                <td class="td-right tabular-nums text-slate-500">{{ fmt(row.totalPv) }}</td>
              </tr>
              <tr v-if="!articleRows.length">
                <td colspan="6" class="td text-center text-slate-400 py-8">还没有已发布的文章</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="!articleStats" class="px-6 py-10 text-center text-slate-400 border-t border-slate-100">
          {{ articlesError ? '文章访问数据加载失败，请稍后刷新重试' : '正在加载文章访问数据…' }}
        </div>

        <div v-if="articleStats" class="px-6 py-3 text-xs text-slate-400 border-t border-slate-100 leading-relaxed">
          访问量来自前台页面访问记录（不含爬虫、后台和登录页）；「累计访问」为该文章接入统计以来的总访问次数；平均停留仅统计已回传时长的访问。
          <template v-if="articleStats.summary.hiddenOrDeletedPv > 0">
            另有 <b class="text-slate-500">{{ fmt(articleStats.summary.hiddenOrDeletedPv) }}</b> 次访问来自已隐藏或已删除的文章（不计入上表）。
          </template>
          <template v-if="!includeAdmin && articleStats.summary.visitedCount === 0">
            <span class="text-amber-600">当前不含管理员访问；想看管理员自己的浏览，请打开右上角「包含管理员访问」。</span>
          </template>
        </div>
      </div>

      <!-- 每日 / 每周 / 每月访问量 -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-100">
        <div class="px-6 pt-5 pb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-lg font-semibold text-slate-800">每日 / 每周 / 每月访问量</h2>
          <span class="text-xs text-slate-400">
            「今日 / 本周 / 本月」统计到今天为止；对比的是上一个同等时间段，所以环比是公平的
          </span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm period-table">
            <thead>
              <tr>
                <th class="text-left">时段</th>
                <th class="text-right">访问量 PV</th>
                <th class="text-right">独立访客 UV</th>
                <th class="text-right">日均访问量</th>
                <th class="text-left">对比时段（访问量 · 访客）</th>
                <th class="text-right">环比（访问量 / 访客）</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in stats.periods" :key="p.key" :class="p.key === 'today' ? 'row-today' : ''">
                <td>
                  <div class="font-semibold text-slate-800">{{ p.label }}</div>
                  <div class="text-xs text-slate-400">{{ dateSpan(p.start, p.end) }}</div>
                </td>
                <td class="text-right font-semibold text-slate-800 tabular-nums text-base">{{ fmt(p.pv) }}</td>
                <td class="text-right text-slate-700 tabular-nums">{{ fmt(p.uv) }}</td>
                <td class="text-right text-slate-600 tabular-nums">{{ fmt1(p.pv / p.days) }}</td>
                <td>
                  <div class="text-slate-600">{{ p.compare.label }}</div>
                  <div class="text-xs text-slate-400 tabular-nums">
                    {{ dateSpan(p.compare.start, p.compare.end) }} · {{ fmt(p.compare.pv) }} 次 · {{ fmt(p.compare.uv) }} 人
                  </div>
                </td>
                <td class="text-right">
                  <span class="text-xs text-slate-400">访问量</span>
                  <ChangeBadge :value="p.compare.pvChange" />
                  <span class="text-xs text-slate-400 ml-3">访客</span>
                  <ChangeBadge :value="p.compare.uvChange" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 访问趋势 -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 class="text-lg font-semibold text-slate-800">访问趋势</h2>
            <p class="text-xs text-slate-400 mt-0.5">
              {{ range.start }} 至 {{ range.end }}
              <template v-if="stats.compare.pv > 0 || stats.compare.uv > 0">
                · 对比上期（{{ stats.compare.start }} 至 {{ stats.compare.end }}）
              </template>
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-4">
            <label class="legend-item"><span class="legend-line" style="background:#3b82f6"></span>访问量 PV
              <input v-model="showPv" type="checkbox" class="accent-blue-600" />
            </label>
            <label class="legend-item"><span class="legend-dash" style="border-color:#10b981"></span>独立访客 UV
              <input v-model="showUv" type="checkbox" class="accent-emerald-500" />
            </label>
            <div class="quick-tabs">
              <button
                v-for="g in GRANULARITIES"
                :key="g.value"
                :class="['quick-tab', granularity === g.value ? 'quick-tab-active' : '']"
                @click="granularity = g.value"
              >{{ g.label }}</button>
            </div>
          </div>
        </div>
        <TrendChart :points="stats.trend.buckets" :show-pv="showPv" :show-uv="showUv" />
        <p v-if="stats.trend.granularity !== 'day'" class="text-xs text-slate-400 mt-2">
          当前按{{ stats.trend.granularity === 'week' ? '周（周一开始）' : '月' }}汇总，每个点的独立访客是该周/月内去重后的人数，不是每天人数相加。
        </p>
      </div>

      <!-- 小时分布 + 设备 + 来源类型 -->
      <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div class="panel xl:col-span-1">
          <h2 class="panel-title">访问时段分布<small>所选范围内各小时的访问量（北京时间）</small></h2>
          <div class="hourly-wrap">
            <div class="flex items-stretch gap-[3px] h-40">
              <div
                v-for="h in stats.hourly"
                :key="h.hour"
                class="flex-1 flex flex-col justify-end h-full"
                :title="`${h.hour}:00 - ${h.hour}:59 · 访问 ${fmt(h.pv)} 次 · 访客 ${fmt(h.uv)} 人`"
              >
                <div class="rounded-sm bg-blue-500/85 hover:bg-blue-600 transition-colors" :style="{ height: `${hourBarHeight(h.pv)}%` }"></div>
              </div>
            </div>
          </div>
          <div class="flex justify-between text-[11px] text-slate-400 mt-1 px-0.5">
            <span>0 点</span><span>6 点</span><span>12 点</span><span>18 点</span><span>23 点</span>
          </div>
          <p class="text-xs text-slate-500 mt-3">
            最活跃时段：<b class="text-slate-800">{{ peakHours }}</b>
          </p>
        </div>

        <div class="panel">
          <h2 class="panel-title">访问设备<small>电脑 / 手机 / 平板</small></h2>
          <BarList :items="deviceRows" color="#6366f1" empty-text="暂无数据" />
        </div>

        <div class="panel">
          <h2 class="panel-title">访问来源<small>访客从哪里来到本站</small></h2>
          <BarList :items="stats.dimensions.referrerType" color="#f59e0b" empty-text="暂无数据" />
          <div class="mt-4 pt-4 border-t border-slate-100">
            <h3 class="text-sm font-medium text-slate-700 mb-2">来源站点 Top</h3>
            <BarList :items="referrerHostRows" color="#f97316" empty-text="暂无外部来源" />
          </div>
        </div>
      </div>

      <!-- 页面 / 浏览器 / 系统 -->
      <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div class="panel">
          <h2 class="panel-title">热门页面<small>访问最多的页面路径</small></h2>
          <BarList :items="pageRows" color="#3b82f6" empty-text="暂无数据" />
        </div>
        <div class="panel">
          <h2 class="panel-title">浏览器<small>按访问量排名</small></h2>
          <BarList :items="stats.dimensions.browser" color="#0ea5e9" empty-text="暂无数据" />
        </div>
        <div class="panel">
          <h2 class="panel-title">操作系统<small>按访问量排名</small></h2>
          <BarList :items="stats.dimensions.platform" color="#14b8a6" empty-text="暂无数据" />
        </div>
      </div>

      <!-- 站点点击 -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-100">
        <div class="px-6 pt-5 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-lg font-semibold text-slate-800">站点点击排行</h2>
            <p class="text-xs text-slate-400 mt-0.5">
              {{ range.start }} 至 {{ range.end }} 共点击 <b class="text-slate-700">{{ fmt(stats.siteClicks.clicks) }}</b> 次；「累计」为该站点历史上被点击的总次数
            </p>
          </div>
          <router-link to="/admin/sites" class="text-sm text-primary hover:underline">管理网站</router-link>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr>
                <th class="th-left w-14">排名</th>
                <th class="th-left">站点</th>
                <th class="th-left">分类</th>
                <th class="th-right">期间点击</th>
                <th class="th-right">占全部点击</th>
                <th class="th-right">累计点击</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in siteClickRows" :key="row.site.id" class="border-t border-slate-100 hover:bg-slate-50">
                <td class="td">{{ index + 1 }}</td>
                <td class="td font-medium text-slate-800 max-w-[320px] truncate">{{ row.site.title }}</td>
                <td class="td text-slate-500">{{ row.site.category?.name || '未分类' }}</td>
                <td class="td-right font-semibold text-primary">{{ fmt(row.clicks) }}</td>
                <td class="td-right text-slate-600">{{ stats.siteClicks.clicks ? ((row.clicks / stats.siteClicks.clicks) * 100).toFixed(1) : '0.0' }}%</td>
                <td class="td-right text-slate-600">{{ fmt(row.site.clickCount) }}</td>
              </tr>
              <tr v-if="!siteClickRows.length">
                <td colspan="6" class="td text-center text-slate-400 py-8">所选时间范围内没有站点被点击</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 专业软件数据统计 -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-100">
        <div class="px-6 pt-5 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-lg font-semibold text-slate-800">专业软件数据统计</h2>
            <p class="text-xs text-slate-400 mt-0.5">
              <template v-if="softwareFallback">
                所选范围暂无点击明细（明细从统计功能上线起记录），以下为<b class="text-slate-700">累计点击排行</b>，累计共 {{ fmt(softwareOverview.totalClicks) }} 次
              </template>
              <template v-else>
                {{ range.start }} 至 {{ range.end }} 共点击软件下载 <b class="text-slate-700">{{ fmt(softwareClicks.clicks) }}</b> 次；「累计」为该软件历史上被点击的总次数
              </template>
            </p>
          </div>
          <router-link to="/admin/software" class="text-sm text-primary hover:underline">管理软件</router-link>
        </div>

        <div class="px-6 pb-5 grid grid-cols-2 xl:grid-cols-4 gap-3">
          <div class="art-sum art-sum-main">
            <span class="art-sum-label">软件总数</span>
            <div class="art-sum-value">{{ fmt(softwareOverview.totalSoftwares) }}<small>个</small></div>
            <span class="art-sum-sub">可见 {{ fmt(softwareOverview.visibleSoftwares) }} 个 · 隐藏 {{ fmt(softwareOverview.hiddenSoftwares) }} 个</span>
          </div>
          <div class="art-sum">
            <span class="art-sum-label">分类 / 下载链接</span>
            <div class="art-sum-value text-blue-600">{{ fmt(softwareOverview.categories) }}<small>个分类</small></div>
            <span class="art-sum-sub">共 {{ fmt(softwareOverview.links) }} 条下载链接</span>
          </div>
          <div class="art-sum">
            <span class="art-sum-label">累计点击次数</span>
            <div class="art-sum-value">{{ fmt(softwareOverview.totalClicks) }}<small>次</small></div>
            <span class="art-sum-sub">所选范围内 {{ fmt(softwareClicks.clicks) }} 次</span>
          </div>
          <div class="art-sum">
            <span class="art-sum-label">被点击过的软件</span>
            <div class="art-sum-value">{{ fmt(softwareOverview.clickedSoftwares) }}<small>/ {{ fmt(softwareOverview.totalSoftwares) }} 个</small></div>
            <span class="art-sum-sub">{{ softwareOverview.totalSoftwares ? `${((softwareOverview.clickedSoftwares / Math.max(1, softwareOverview.visibleSoftwares)) * 100).toFixed(1)}% 的可见软件有点击` : '暂无软件' }}</span>
          </div>
        </div>

        <div class="overflow-x-auto border-t border-slate-100">
          <table class="w-full text-sm">
            <thead>
              <tr>
                <th class="th-left w-14">排名</th>
                <th class="th-left">软件</th>
                <th class="th-left">分类</th>
                <th class="th-right">期间点击</th>
                <th class="th-right">占全部点击</th>
                <th class="th-right">累计点击</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in softwareClickRows" :key="row.software.id" class="border-t border-slate-100 hover:bg-slate-50">
                <td class="td">{{ index + 1 }}</td>
                <td class="td font-medium text-slate-800 max-w-[320px] truncate">
                  <a :href="`/software/${row.software.id}`" target="_blank" rel="noopener" class="hover:text-primary hover:underline">{{ row.software.name }}</a>
                </td>
                <td class="td text-slate-500">{{ row.software.category?.name || '未分类' }}</td>
                <td class="td-right font-semibold text-primary">{{ fmt(row.clicks) }}</td>
                <td class="td-right text-slate-600">{{ ((row.clicks / softwareClickDenom) * 100).toFixed(1) }}%</td>
                <td class="td-right text-slate-600">{{ fmt(row.software.clickCount) }}</td>
              </tr>
              <tr v-if="!softwareClickRows.length">
                <td colspan="6" class="td text-center text-slate-400 py-8">所选时间范围内没有软件被点击</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="px-6 py-3 text-xs text-slate-400 border-t border-slate-100 leading-relaxed">
          「期间点击」来自前台软件页面点击下载按钮的记录，从本统计功能上线起开始明细记录；「累计点击」为软件的历史总点击次数。所选范围没有明细时，表格自动改展示累计点击排行。
        </div>
      </div>

      <!-- 口径说明 -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-100 p-6 text-sm text-slate-600 leading-relaxed">
        <h2 class="text-base font-semibold text-slate-800 mb-3">统计口径说明</h2>
        <ul class="space-y-1.5 list-disc pl-5">
          <li><b>访问量 PV</b>：前台页面每打开一次记 1 次（后台和登录页不计入）。</li>
          <li><b>独立访客 UV</b>：同一段时间内按「网络 + 浏览器」去重的人数。同一个人换网络或换浏览器会被算作 2 位访客；跨周、跨月的访客数是去重后的，不是每天人数相加。</li>
          <li><b>新访客 / 回访访客</b>：所选时间内第一次到访的是新访客，之前来过的是回访访客。</li>
          <li><b>环比</b>：与紧邻的上一个等长时间段比较，例如「本周」对比「上周同期（周一到同样的星期几）」，「上月同期」同理。上期没有数据时显示「—」。</li>
          <li><b>防刷与隐私</b>：同一访客 3 秒内重复刷新同一页面只算一次，搜索引擎爬虫不计入；数据库只保存不可逆的访客指纹，不保存访客 IP。</li>
          <li><b>数据范围</b>：自 {{ stats.allTime.firstDay || '接入当天' }} 起开始记录，原始访问明细保留 2 年，点击次数不受此限制。</li>
          <li>数据更新于 {{ updatedAtText }}，停留在本页时每 60 秒自动刷新。</li>
        </ul>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, defineComponent, h } from 'vue'
import { ElMessage } from 'element-plus'
import { statsApi } from '../api/stats'
import { BLOG_COLORS } from '../api/blog'
import { fmt, fmt1, fmtDateISO as fmtDate, fmtDuration } from '../utils/format'
import {
  pad2 as pad,
  toDayKey as toKey,
  todayKey,
  shiftDayKey as addDays,
  diffDaysInclusive as diffDays,
  monthStartKey as monthStartOf,
  lastMonthRange as prevMonthRange
} from '../utils/date'
import TrendChart from '../components/charts/TrendChart.vue'
import BarList from '../components/charts/BarList.vue'

const QUICK_RANGES = [
  { key: 'today', label: '今日' },
  { key: 'last7d', label: '近 7 天' },
  { key: 'last30d', label: '近 30 天' },
  { key: 'last90d', label: '近 90 天' },
  { key: 'thisMonth', label: '本月' },
  { key: 'lastMonth', label: '上月' }
]
const GRANULARITIES = [
  { value: 'auto', label: '自动' },
  { value: 'day', label: '按日' },
  { value: 'week', label: '按周' },
  { value: 'month', label: '按月' }
]
const DEVICE_NAME = { desktop: '电脑端', mobile: '手机端', tablet: '平板' }

/* 日期工具来自 utils/date.js，展示格式化来自 utils/format.js */

/* ---------- 时间范围 ---------- */
const today = todayKey()
const range = ref({ start: addDays(today, -29), end: today })
const activeQuick = ref('last30d')
const customRange = ref([range.value.start, range.value.end])
const rangeDays = computed(() => diffDays(range.value.start, range.value.end))

function applyQuick(key) {
  const t = todayKey()
  switch (key) {
    case 'today': return { start: t, end: t }
    case 'last7d': return { start: addDays(t, -6), end: t }
    case 'last30d': return { start: addDays(t, -29), end: t }
    case 'last90d': return { start: addDays(t, -89), end: t }
    case 'thisMonth': return { start: monthStartOf(t), end: t }
    case 'lastMonth': return prevMonthRange()
    default: return null
  }
}
function selectQuick(key) {
  const next = applyQuick(key)
  if (!next) return
  activeQuick.value = key
  range.value = next
}
function onCustomRange(value) {
  if (!value || value.length !== 2) return
  activeQuick.value = 'custom'
  range.value = { start: value[0], end: value[1] }
}
function isFutureDate(date) {
  return toKey(date) > todayKey()
}

/* ---------- 数据加载 ---------- */
const stats = ref(null)
const articleStats = ref(null)
const articlesError = ref(false)
const loading = ref(false)
const error = ref('')
const includeAdmin = ref(false)
const granularity = ref('auto')
const showPv = ref(true)
const showUv = ref(true)
const updatedAt = ref(null)
const exporting = ref(false)
let requestSeq = 0

async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = ''
  articlesError.value = false
  try {
    const params = {
      start: range.value.start,
      end: range.value.end,
      includeAdmin: includeAdmin.value
    }
    // 访问汇总和文章访问互相独立，并行请求；文章统计失败不影响整页展示
    const [visitsRes, articlesRes] = await Promise.allSettled([
      statsApi.getVisits({ ...params, granularity: granularity.value }),
      statsApi.getArticles(params)
    ])
    // 只采纳最后一次请求的结果，避免快速切换时旧数据覆盖新数据
    if (seq !== requestSeq) return
    if (visitsRes.status !== 'fulfilled') throw visitsRes.reason
    stats.value = visitsRes.value.data
    if (articlesRes.status === 'fulfilled') {
      articleStats.value = articlesRes.value.data
    } else {
      articleStats.value = null
      articlesError.value = true
    }
    updatedAt.value = new Date()
  } catch (err) {
    if (seq !== requestSeq) return
    error.value = err.response?.data?.error || '统计数据加载失败，请稍后重试'
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

let timer = null
function startAutoRefresh() {
  stopAutoRefresh()
  timer = setInterval(() => {
    if (document.visibilityState === 'visible') load()
  }, 60 * 1000)
}
function stopAutoRefresh() {
  if (timer) clearInterval(timer)
  timer = null
}

async function handleExport() {
  exporting.value = true
  try {
    const res = await statsApi.exportVisits({ start: range.value.start, end: range.value.end, includeAdmin: includeAdmin.value })
    const url = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = url
    a.download = `访问统计报表_${range.value.start}_${range.value.end}.xlsx`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    ElMessage.success('报表已导出')
  } catch (err) {
    ElMessage.error('导出失败，请稍后重试')
  } finally {
    exporting.value = false
  }
}

watch([range, includeAdmin, granularity], load, { deep: true, immediate: false })
onMounted(() => {
  load()
  startAutoRefresh()
})
onBeforeUnmount(stopAutoRefresh)

/* ---------- 展示辅助 ---------- */
/** 日期简写：今年只显示 月-日，跨年才带年份；起止同一天只显示一个 */
function shortDate(key) {
  const [y, m, d] = key.split('-')
  return Number(y) === new Date().getFullYear() ? `${m}-${d}` : key
}
function dateSpan(start, end) {
  return start === end ? shortDate(start) : `${shortDate(start)} ~ ${shortDate(end)}`
}

/** 环比徽标：正数绿色上升，负数红色下降，null 表示上期无数据 */
const ChangeBadge = defineComponent({
  props: { value: { type: Number, default: null }, label: { type: String, default: '' } },
  setup(props) {
    return () => {
      if (props.value === null || props.value === undefined) {
        return h('span', { class: 'text-slate-400', title: '上一个时间段没有数据，无法计算环比' }, `— ${props.label ? `对比${props.label}无数据` : '上期无数据'}`)
      }
      const up = props.value > 0
      const down = props.value < 0
      const cls = up ? 'change-up' : down ? 'change-down' : 'text-slate-400'
      const arrow = up ? '▲' : down ? '▼' : ''
      const text = `${arrow} ${up ? '+' : ''}${props.value}%`
      return h('span', { class: `change-badge ${cls}` }, [h('span', { class: 'arrow' }, text), props.label ? h('span', { class: 'text-slate-400 ml-1' }, `对比${props.label}`) : null])
    }
  }
})

const kpiCards = computed(() => {
  const s = stats.value
  if (!s) return []
  const cmp = s.compare
  return [
    { label: '访问量 PV', value: s.summary.pv, change: cmp.pvChange, compareLabel: `上期（${fmt(cmp.pv)}）` },
    { label: '独立访客 UV', value: s.summary.uv, change: cmp.uvChange, compareLabel: `上期（${fmt(cmp.uv)}）` },
    { label: '新访客', value: s.summary.newVisitors, sub: `回访访客 ${fmt(s.summary.returningVisitors)} 人` },
    { label: '日均访问量', value: fmt1(s.summary.avgDailyPv), sub: s.summary.peak ? `单日最高 ${fmt(s.summary.peak.pv)} 次（${s.summary.peak.day}）` : '所选范围内暂无访问' },
    { label: '人均访问次数', value: s.summary.avgPvPerVisitor.toFixed(2), sub: '访问量 ÷ 独立访客' },
    { label: '站点点击次数', value: s.siteClicks.clicks, sub: `期间共点击导航站点 ${fmt(s.siteClicks.clicks)} 次` }
  ]
})

const deviceRows = computed(() =>
  (stats.value?.dimensions.device || []).map((d) => ({ ...d, key: d.name, name: DEVICE_NAME[d.name] || d.name }))
)
const referrerHostRows = computed(() =>
  (stats.value?.dimensions.referrerHost || []).map((r) => ({ ...r, name: r.name || '直接访问（无来源）' }))
)
const pageRows = computed(() =>
  (stats.value?.dimensions.page || []).map((p) => ({ ...p, name: p.name === '/' ? '/ （首页）' : p.name }))
)
const siteClickRows = computed(() => stats.value?.siteClicks.topSites || [])

/* ---------- 专业软件数据统计 ---------- */
const softwareClicks = computed(() => stats.value?.softwareClicks || { clicks: 0, overview: {}, topSoftware: [] })
const softwareOverview = computed(() => ({
  totalSoftwares: 0,
  visibleSoftwares: 0,
  hiddenSoftwares: 0,
  categories: 0,
  links: 0,
  clickedSoftwares: 0,
  totalClicks: 0,
  ...(softwareClicks.value.overview || {})
}))
const softwareClickRows = computed(() => {
  const list = softwareClicks.value.topSoftware || []
  if (list.length) return list
  // 所选范围没有明细（功能上线前的历史点击）时，回退展示累计点击排行
  return softwareClicks.value.topByTotal || []
})
const softwareFallback = computed(
  () => !(softwareClicks.value.topSoftware || []).length && (softwareClicks.value.topByTotal || []).length > 0
)
/** 占比分母：明细视图用期间点击数，兜底视图用累计点击数 */
const softwareClickDenom = computed(() =>
  softwareFallback.value
    ? Math.max(1, softwareOverview.value.totalClicks)
    : Math.max(1, softwareClicks.value.clicks || 0)
)

/* ---------- 文章访问统计 ---------- */
const articleRows = computed(() => articleStats.value?.articles || [])
const maxArticlePv = computed(() => Math.max(1, ...articleRows.value.map((a) => a.pv)))
function pvBarWidth(pv) {
  return Math.max(pv > 0 ? 4 : 0, Math.round((pv / maxArticlePv.value) * 100))
}
function catTagStyle(color) {
  const c = BLOG_COLORS[color] || BLOG_COLORS.blue
  return { color: c.text, background: c.bg }
}

const maxHourlyPv = computed(() => Math.max(1, ...(stats.value?.hourly || []).map((h) => h.pv)))
function hourBarHeight(pv) {
  return Math.max(pv > 0 ? 3 : 0, Math.round((pv / maxHourlyPv.value) * 100))
}
const peakHours = computed(() => {
  const hours = stats.value?.hourly || []
  const max = Math.max(0, ...hours.map((h) => h.pv))
  if (!max) return '暂无数据'
  const names = hours.filter((h) => h.pv === max).map((h) => `${pad(h.hour)}:00-${pad(h.hour)}:59`)
  return names.length > 4 ? `${names.slice(0, 3).join('、')} 等 ${names.length} 个时段` : names.join('、')
})
const updatedAtText = computed(() => {
  if (!updatedAt.value) return '—'
  const d = updatedAt.value
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
})
</script>

<style scoped>
.quick-tabs {
  display: inline-flex;
  background: #f1f5f9;
  border-radius: 10px;
  padding: 3px;
  gap: 2px;
}
.quick-tab {
  padding: 6px 14px;
  border-radius: 8px;
  font-size: 13px;
  color: #475569;
  transition: all 0.15s;
  white-space: nowrap;
}
.quick-tab:hover {
  color: #1e293b;
}
.quick-tab-active {
  background: #fff;
  color: #2563eb;
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}
.realtime-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #ecfdf5;
  color: #047857;
  font-size: 13px;
  font-weight: 500;
}
.realtime-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #10b981;
  animation: pulse 1.8s ease-in-out infinite;
}
@keyframes pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.35; transform: scale(0.8); }
}
.notice {
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e40af;
  border-radius: 12px;
  padding: 12px 16px;
  font-size: 14px;
  line-height: 1.6;
}
.notice-warn {
  background: #fffbeb;
  border-color: #fde68a;
  color: #92400e;
}
.kpi-card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 16px 18px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}
.change-badge {
  display: inline-flex;
  align-items: center;
  font-weight: 600;
  font-size: 12px;
  white-space: nowrap;
}
.change-up { color: #059669; }
.change-down { color: #e11d48; }
.period-table th {
  padding: 10px 12px;
  font-weight: 500;
  color: #64748b;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  white-space: nowrap;
}
.period-table th.text-right { text-align: right; }
.period-table th.text-left { text-align: left; }
.period-table td {
  padding: 12px;
  border-bottom: 1px solid #f1f5f9;
  white-space: nowrap;
}
.period-table tbody tr:last-child td {
  border-bottom: none;
}
.period-table tbody tr:hover td {
  background: #f8fafc;
}
.row-today td {
  background: #eff6ff;
}
.row-today td:first-child {
  box-shadow: inset 3px 0 0 #3b82f6;
}
.panel {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  min-width: 0;
}
.panel-title {
  font-size: 16px;
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 14px;
}
.panel-title small {
  display: block;
  font-size: 12px;
  font-weight: 400;
  color: #94a3b8;
  margin-top: 2px;
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #475569;
  cursor: pointer;
}
.legend-line {
  width: 18px;
  height: 3px;
  border-radius: 2px;
}
.legend-dash {
  width: 18px;
  height: 0;
  border-top: 3px dashed #10b981;
}
.hourly-wrap {
  display: flex;
  flex-direction: column;
}
.th-left { text-align: left; }
.th-right { text-align: right; }
table thead th {
  padding: 10px 16px;
  font-weight: 500;
  color: #64748b;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  white-space: nowrap;
}
.td {
  padding: 11px 16px;
  color: #334155;
  white-space: nowrap;
}
.td-right {
  padding: 11px 16px;
  text-align: right;
  white-space: nowrap;
}

/* ---------- 文章访问统计 ---------- */
.art-sum {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  min-width: 0;
}
.art-sum-main {
  background: linear-gradient(135deg, #eff6ff, #f0f9ff);
  border-color: #bfdbfe;
}
.art-sum-label {
  font-size: 12px;
  color: #64748b;
}
.art-sum-value {
  font-size: 28px;
  font-weight: 700;
  color: #1e293b;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.art-sum-value small {
  font-size: 13px;
  font-weight: 500;
  color: #94a3b8;
  margin-left: 4px;
}
.art-sum-sub {
  font-size: 12px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.art-table tbody td {
  border-top: 1px solid #f1f5f9;
  vertical-align: middle;
}
.art-table tbody tr:hover td {
  background: #f8fafc;
}
.art-row-zero .art-title {
  color: #64748b;
  font-weight: 500;
}
.art-cell {
  max-width: 0;
  width: 56%;
  min-width: 260px;
}
.art-title {
  display: block;
  font-weight: 600;
  color: #1e293b;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.art-title:hover {
  color: #2563eb;
  text-decoration: underline;
}
.art-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 5px;
  font-size: 12px;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
}
.mini-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  flex: none;
}
.mini-tag-pin {
  color: #b45309;
  background: #fef3c7;
}
.rank-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  font-variant-numeric: tabular-nums;
}
.rank-1 { background: linear-gradient(135deg, #f59e0b, #f97316); }
.rank-2 { background: linear-gradient(135deg, #94a3b8, #64748b); }
.rank-3 { background: linear-gradient(135deg, #d97706, #b45309); }
.pv-bar {
  height: 4px;
  margin-top: 6px;
  border-radius: 999px;
  background: #e2e8f0;
  overflow: hidden;
  min-width: 90px;
}
.pv-bar-inner {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #60a5fa, #3b82f6);
  transition: width 0.3s;
}
</style>
