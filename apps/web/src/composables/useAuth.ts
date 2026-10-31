import type { AuthUser } from '@zoo-v5/contracts'
import { computed, ref } from 'vue'
import { fetchMe, login as loginApi, logoutApi } from '@/api/auth'
import { getAccessToken, setAccessToken } from '@/api/http'

const user = ref<AuthUser | null>(null)
const bootstrapped = ref(false)

export function useAuth() {
  const isLoggedIn = computed(() => !!getAccessToken() && !!user.value)

  async function bootstrap() {
    if (bootstrapped.value) return
    bootstrapped.value = true
    if (!getAccessToken()) return
    try {
      const me = await fetchMe()
      user.value = me.user
    } catch {
      setAccessToken(null)
      user.value = null
    }
  }

  async function login(username: string, password: string) {
    const res = await loginApi({ username, password })
    setAccessToken(res.accessToken)
    if (res.user) {
      user.value = res.user
    } else {
      const me = await fetchMe()
      user.value = me.user
    }
  }

  async function logout() {
    try {
      await logoutApi()
    } catch {
      /* ignore */
    }
    setAccessToken(null)
    user.value = null
  }

  return {
    user,
    isLoggedIn,
    bootstrap,
    login,
    logout,
  }
}
