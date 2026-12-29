<template>
  <div class="min-h-screen admin-tech flex items-center justify-center p-4">
    <div class="w-full max-w-md">
      <div class="text-center mb-8">
        <div class="w-16 h-16 admin-logo rounded-xl flex items-center justify-center mx-auto mb-4 overflow-hidden">
          <img v-if="settings.logo" :src="getImageUrl(settings.logo)" alt="" class="w-full h-full object-contain" />
          <span v-else class="text-white text-2xl font-bold">T</span>
        </div>
        <h1 class="text-xl font-bold text-slate-800">TabHub 导航 管理后台</h1>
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

          <el-form-item>
            <el-input
              v-model="server"
              placeholder="服务器地址，如 https://nav.example.com"
              size="large"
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
          电脑端「TabHub」· TabHub 导航管理后台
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
import { getServer, setServer } from '../api/server'
import '../assets/admin-tech.css'
import 'element-plus/es/components/message-box/style/css'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const { settings } = useSettings()

const formRef = ref(null)
const loading = ref(false)
const server = ref(getServer())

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

    const serverUrl = String(server.value || '').trim().replace(/\/+$/, '')
    if (!/^https?:\/\//i.test(serverUrl)) {
      ElMessage.error('服务器地址需以 http:// 或 https:// 开头')
      return
    }
    setServer(serverUrl)
    loading.value = true

    try {
      await authStore.login(form.value.username, form.value.password)
      ElMessage.success('登录成功')
      // 登录后回到被中断的页面（如刚填一半的「添加网站」），没有则进后台首页
      const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
      const target = redirect.startsWith('/') ? redirect : '/admin/add'
      router.replace(target)
    } catch (err) {
      const msg =
        err.response?.data?.error ||
        (!err.response
          ? '无法连接服务器，请检查服务器地址是否正确、网络是否可用'
          : '登录失败')
      ElMessage.error(msg)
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
