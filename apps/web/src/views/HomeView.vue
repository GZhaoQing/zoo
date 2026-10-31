<script setup lang="ts">
import type { GitSubmission, PingResponse, SkillSummary } from '@zoo-v5/contracts'
import { ChevronRight } from '@lucide/vue'
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { fetchSkills } from '@/api/skills'

const ping = ref<PingResponse | null>(null)
const skills = ref<SkillSummary[]>([])
const submissions = ref<GitSubmission[]>([])
const error = ref<string | null>(null)
const loading = ref(true)

async function load() {
  loading.value = true
  error.value = null
  try {
    const [pingRes, skillsList, subsRes] = await Promise.all([
      fetch('/api/ping'),
      fetchSkills(),
      fetch('/api/submissions'),
    ])

    if (!pingRes.ok) {
      throw new Error('Service unreachable — start @zoo-v5/service with ZOO_SKILLS_GIT_DIR.')
    }

    ping.value = (await pingRes.json()) as PingResponse
    skills.value = skillsList
    if (subsRes.ok) {
      submissions.value = ((await subsRes.json()) as { submissions: GitSubmission[] }).submissions
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load'
  } finally {
    loading.value = false
  }
}

onMounted(load)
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
        <ul v-if="skills.length" class="divide-y divide-border rounded-lg border border-border">
          <li v-for="skill in skills" :key="skill.slug">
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
        <p v-else-if="!loading" class="text-sm text-muted-foreground">No skills in repository.</p>
      </CardContent>
    </Card>

    <Card v-if="submissions.length">
      <CardHeader>
        <CardTitle>Reviews</CardTitle>
        <CardDescription>Open submissions (Git branches)</CardDescription>
      </CardHeader>
      <CardContent>
        <ul class="space-y-2 text-sm">
          <li
            v-for="sub in submissions"
            :key="sub.id"
            class="rounded-md border border-border px-3 py-2"
          >
            <span class="font-medium">{{ sub.title }}</span>
            <span class="text-muted-foreground">
              — {{ sub.skillName }} · {{ sub.status }}
            </span>
          </li>
        </ul>
      </CardContent>
    </Card>
  </div>
</template>
