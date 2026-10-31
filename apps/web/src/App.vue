<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/composables/useAuth'

const { user, isLoggedIn, bootstrap, logout } = useAuth()

onMounted(() => {
  void bootstrap()
})

async function onLogout() {
  await logout()
}
</script>

<template>
  <div class="min-h-svh bg-background text-foreground">
    <header class="border-b border-border">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <RouterLink to="/" class="hover:opacity-90">
          <h1 class="text-xl font-semibold tracking-tight">zoo-v5</h1>
          <p class="text-sm text-muted-foreground">Skill library — browse &amp; preview</p>
        </RouterLink>
        <nav class="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" as-child>
            <RouterLink to="/">Skills</RouterLink>
          </Button>
          <Button variant="ghost" size="sm" as-child>
            <RouterLink to="/reviews">Reviews</RouterLink>
          </Button>
          <template v-if="isLoggedIn && user">
            <span class="hidden text-sm text-muted-foreground sm:inline">{{ user.displayName }}</span>
            <Button variant="outline" size="sm" @click="onLogout">Logout</Button>
          </template>
          <Button v-else variant="outline" size="sm" as-child>
            <RouterLink to="/login">Login</RouterLink>
          </Button>
        </nav>
      </div>
    </header>
    <RouterView />
  </div>
</template>
