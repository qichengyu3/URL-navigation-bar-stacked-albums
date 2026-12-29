<template>
  <div class="min-h-screen admin-tech flex items-center justify-center p-4">
    <div class="w-full max-w-md">
      <div class="text-center mb-8">
        <div class="w-16 h-16 admin-logo rounded-xl flex items-center justify-center mx-auto mb-4 overflow-hidden">
          <img v-if="settings.logo" :src="getImageUrl(settings.logo)" alt="" class="w-full h-full object-contain" />
          <span v-else class="text-white text-2xl font-bold">{{ (settings.siteName || 'T').slice(0, 1) }}</span>
        </div>
        <h1 class="text-xl font-bold text-slate-800">{{ settings.siteName || 'TabHub 导航' }} 管理后台</h1>
        <p class="text-slate-500 mt-2">请登录以继续</p>
      </div>

      <div class="bg-white rounded-lg border border-slate-200 shadow-sm p-8">
        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          @submit.prevent="handleLogin"
        >
          <el-form-item prop="username">
            <el-input
              v-model="form.username"
              placeholder="用户名"
              size="large"
              :prefix-icon="User"
            />
          </el-form-item>

          <el-form-item prop="password">
            <el-input
              v-model="form.password"
              type="password"
              placeholder="密码"
              size="large"
              :prefix-icon="Lock"
              show-password
              @keyup.enter="handleLogin"
            />
          </el-form-item>

          <el-button
            type="primary"
            size="large"
            :loading="loading"
            class="w-full"
            @click="handleLogin"
          >
            登录
          </el-button>
        </el-form>

        <p class="text-center text-sm text-slate-400 mt-4">
          本站为个人站点，未开放注册
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Lock } from '@element-plus/icons-vue'
import { useAuthStore } from '../stores/auth'
import { useSettings, getImageUrl } from '../composables/useSettings'
import '../assets/admin-tech.css'
import 'element-plus/es/components/message-box/style/css'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const { settings } = useSettings()

const formRef = ref(null)
const loading = ref(false)

const form = ref({
  username: '',
  password: ''
})

const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

async function handleLogin() {
  if (!formRef.value) return

  await formRef.value.validate(async (valid) => {
    if (!valid) return

    loading.value = true

    try {
      await authStore.login(form.value.username, form.value.password)
      ElMessage.success('登录成功')
      // 登录后回到被中断的页面（如刚填一半的「添加网站」），没有则进后台首页
      const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
      const target = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/admin'
      router.replace(target)
    } catch (err) {
      ElMessage.error(err.response?.data?.error || '登录失败')
    } finally {
      loading.value = false
    }
  })
}

onMounted(() => {
  if (route.query.expired === '1') {
    ElMessage.warning('登录已过期，请重新登录（刚才填写的内容已自动暂存）')
  }
})
</script>
