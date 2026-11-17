<script setup lang="ts">
import type { PingResponse, SkillSummary } from '@zoo-v5/contracts'
import { ChevronRight } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { fetchSkills } from '@/api/skills'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

const ping = ref<PingResponse | null>(null)
const skills = ref<SkillSummary[]>([])
const error = ref<string | null>(null)
const loading = ref(true)

async function load() {
  loading.value = true
  error.value = null
  try {
    const [pingRes, skillsList] = await Promise.all([
      fetch('/api/ping'),
      fetchSkills(),
    ])

    if (!pingRes.ok) {
      throw new Error('Service unreachable — start @zoo-v5/service with ZOO_SKILLS_GIT_DIR.')
    }

    ping.value = (await pingRes.json()) as PingResponse
    skills.value = skillsList
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load'
  } finally {
    loading.value = false
  }
}

onMounted(load)

const grouped = computed(() => {
  const byCategory = new Map<string, SkillSummary[]>()
  const uncategorized: SkillSummary[] = []
  for (const skill of skills.value) {
    if (skill.category) {
      const list = byCategory.get(skill.category) ?? []
      list.push(skill)
      byCategory.set(skill.category, list)
    } else {
      uncategorized.push(skill)
    }
  }
  const categories = [...byCategory.entries()].sort(([a], [b]) => a.localeCompare(b))
  return { categories, uncategorized }
})
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6 p-6">
    <Card>
      <CardHeader>
        <CardTitle>Service</CardTitle>
        <CardDescription>FastAPI + local Git (`ZOO_SKILLS_GIT_DIR`)</CardDescription>
      </CardHeader>
      <CardContent>
        <p v-if="loading" class="text-sm text-muted-foreground">Checking /api/ping…</p>
        <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>
        <p v-else-if="ping" class="text-sm">
          <span class="font-medium text-primary">{{ ping.service }}</span>
          — OK
        </p>
      </CardContent>
    </Card>

    <Card>
      <CardHeader class="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Skill library</CardTitle>
          <CardDescription>Open a skill to browse files at its gitRef.</CardDescription>
        </div>
        <Button variant="outline" size="sm" :disabled="loading" @click="load">Refresh</Button>
      </CardHeader>
      <CardContent>
        <div v-if="skills.length" class="space-y-6">
          <section v-for="[category, items] in grouped.categories" :key="category" class="space-y-2">
            <h3 class="text-sm font-medium text-muted-foreground">{{ category }}</h3>
            <ul class="divide-y divide-border rounded-lg border border-border">
              <li v-for="skill in items" :key="skill.slug">
                <RouterLink
                  :to="{ name: 'skill-browser', params: { slug: skill.slug } }"
                  class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                >
                  <div class="min-w-0 flex-1">
                    <p class="font-medium">{{ skill.name }}</p>
                    <p class="truncate text-sm text-muted-foreground">{{ skill.description }}</p>
                    <p class="mt-0.5 font-mono text-xs text-muted-foreground">{{ skill.path }} · {{ skill.gitRef }}</p>
                  </div>
                  <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
                </RouterLink>
              </li>
            </ul>
          </section>
          <ul
            v-if="grouped.uncategorized.length"
            class="divide-y divide-border rounded-lg border border-border"
          >
            <li v-for="skill in grouped.uncategorized" :key="skill.slug">
              <RouterLink
                :to="{ name: 'skill-browser', params: { slug: skill.slug } }"
                class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
              >
                <div class="min-w-0 flex-1">
                  <p class="font-medium">{{ skill.name }}</p>
                  <p class="truncate text-sm text-muted-foreground">{{ skill.description }}</p>
                  <p class="mt-0.5 font-mono text-xs text-muted-foreground">{{ skill.gitRef }}</p>
                </div>
                <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
              </RouterLink>
            </li>
          </ul>
        </div>
        <p v-else-if="!loading" class="text-sm text-muted-foreground">No skills in repository.</p>
      </CardContent>
    </Card>

    <Card>
      <CardHeader class="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Reviews</CardTitle>
          <CardDescription>Git-backed submissions — accept merges or fork locally.</CardDescription>
        </div>
        <Button variant="outline" size="sm" as-child>
          <RouterLink to="/reviews">Open reviews</RouterLink>
        </Button>
      </CardHeader>
      <CardContent>
        <p class="text-sm text-muted-foreground">
          Browse open submissions without signing in. Sign in as maintainer to Accept or Fork.
        </p>
      </CardContent>
    </Card>
  </div>
</template>
