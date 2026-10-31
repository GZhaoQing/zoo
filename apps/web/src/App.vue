<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <div class="min-h-svh bg-background text-foreground">
    <header class="border-b border-border">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <RouterLink to="/" class="hover:opacity-90">
          <h1 class="text-xl font-semibold tracking-tight">zoo-v5</h1>
          <p class="text-sm text-muted-foreground">Skill library — browse &amp; preview</p>
        </RouterLink>
      </div>
    </header>
    <RouterView />
  </div>
</template>
