<script setup lang="ts">
import type { GitSubmission, PingResponse, SkillSummary } from '@zoo-v5/contracts'
import { onMounted, ref } from 'vue'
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
const submissions = ref<GitSubmission[]>([])
const error = ref<string | null>(null)
const loading = ref(true)

async function load() {
  loading.value = true
  error.value = null
  try {
    const [pingRes, skillsRes, subsRes] = await Promise.all([
      fetch('/api/ping'),
      fetch('/api/skills'),
      fetch('/api/submissions'),
    ])

    if (!pingRes.ok || !skillsRes.ok || !subsRes.ok) {
      throw new Error('Service unreachable — start @zoo-v5/service on port 43124.')
    }

    ping.value = (await pingRes.json()) as PingResponse
    skills.value = ((await skillsRes.json()) as { skills: SkillSummary[] }).skills
    submissions.value = ((await subsRes.json()) as { submissions: GitSubmission[] }).submissions
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="min-h-svh bg-background text-foreground">
    <header class="border-b border-border">
      <div class="mx-auto flex max-w-3xl items-center justify-between gap-4 p-6">
        <div>
          <h1 class="text-xl font-semibold tracking-tight">zoo-v5</h1>
          <p class="text-sm text-muted-foreground">
            Skill library &amp; collaboration — Browser layer (Git-backed versioning).
          </p>
        </div>
        <Button variant="outline" size="sm" :disabled="loading" @click="load">
          Refresh
        </Button>
      </div>
    </header>

    <main class="mx-auto grid max-w-3xl gap-6 p-6 md:grid-cols-2">
      <Card class="md:col-span-2">
        <CardHeader>
          <CardTitle>Service</CardTitle>
          <CardDescription>Shared backend for web UI and CLI.</CardDescription>
        </CardHeader>
        <CardContent>
          <p v-if="loading" class="text-sm text-muted-foreground">Checking /api/ping…</p>
          <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>
          <p v-else-if="ping" class="text-sm">
            <span class="font-medium text-primary">{{ ping.service }}</span>
            — OK at {{ ping.timestamp }}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Skills</CardTitle>
          <CardDescription>Library stub (canonical history in Git).</CardDescription>
        </CardHeader>
        <CardContent>
          <ul v-if="skills.length" class="space-y-3 text-sm">
            <li
              v-for="skill in skills"
              :key="skill.slug"
              class="rounded-lg border border-border p-3"
            >
              <p class="font-medium">{{ skill.name }}</p>
              <p class="text-muted-foreground">{{ skill.description }}</p>
              <p class="mt-1 font-mono text-xs text-muted-foreground">{{ skill.gitRef }}</p>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">No skills loaded.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reviews</CardTitle>
          <CardDescription>PR/MR submissions (branch + commit, not a version table).</CardDescription>
        </CardHeader>
        <CardContent>
          <ul v-if="submissions.length" class="space-y-3 text-sm">
            <li
              v-for="sub in submissions"
              :key="sub.id"
              class="rounded-lg border border-border p-3"
            >
              <p class="font-medium">{{ sub.title }}</p>
              <p class="text-muted-foreground">
                {{ sub.skillName }} · {{ sub.branch }} → {{ sub.baseBranch }}
              </p>
              <p class="mt-1 font-mono text-xs">
                {{ sub.headCommitSha }} · {{ sub.status }}
              </p>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">No open submissions.</p>
        </CardContent>
      </Card>
    </main>
  </div>
</template>
