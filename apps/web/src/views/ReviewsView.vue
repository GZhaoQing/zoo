<script setup lang="ts">
import type { GitSubmission } from '@zoo-v5/contracts'
import { Loader2 } from '@lucide/vue'
import { onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { acceptSubmission, fetchSubmission, fetchSubmissions, forkSubmission } from '@/api/submissions'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useAuth } from '@/composables/useAuth'

const { isLoggedIn, user } = useAuth()

const submissions = ref<GitSubmission[]>([])
const selectedId = ref<string | null>(null)
const detail = ref<GitSubmission | null>(null)
const loading = ref(true)
const detailLoading = ref(false)
const actionLoading = ref(false)
const error = ref<string | null>(null)
const actionError = ref<string | null>(null)

async function loadList() {
  loading.value = true
  error.value = null
  try {
    submissions.value = await fetchSubmissions()
    if (!selectedId.value && submissions.value[0]) {
      selectedId.value = submissions.value[0].id
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load submissions'
  } finally {
    loading.value = false
  }
}

async function loadDetail(id: string) {
  detailLoading.value = true
  actionError.value = null
  try {
    detail.value = await fetchSubmission(id)
  } catch (e) {
    detail.value = null
    actionError.value = e instanceof Error ? e.message : 'Failed to load submission'
  } finally {
    detailLoading.value = false
  }
}

watch(selectedId, (id) => {
  if (id) loadDetail(id)
})

async function accept() {
  if (!selectedId.value || !isLoggedIn.value) return
  actionLoading.value = true
  actionError.value = null
  try {
    const res = await acceptSubmission(selectedId.value)
    detail.value = res.submission
    await loadList()
    selectedId.value = res.submission.id
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Accept failed'
  } finally {
    actionLoading.value = false
  }
}

async function fork() {
  if (!selectedId.value || !isLoggedIn.value) return
  actionLoading.value = true
  actionError.value = null
  try {
    const res = await forkSubmission(selectedId.value)
    detail.value = res.submission
    await loadList()
    selectedId.value = res.submission.id
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Fork failed'
  } finally {
    actionLoading.value = false
  }
}

function statusClass(status: GitSubmission['status']) {
  if (status === 'open') return 'bg-primary/10 text-primary'
  if (status === 'merged') return 'bg-muted text-foreground'
  return 'bg-secondary text-secondary-foreground'
}

onMounted(async () => {
  await loadList()
  if (selectedId.value) await loadDetail(selectedId.value)
})
</script>

<template>
  <div class="mx-auto grid max-w-6xl gap-6 p-6 lg:grid-cols-[minmax(260px,320px)_1fr]">
    <Card class="h-fit">
      <CardHeader>
        <CardTitle>Submissions</CardTitle>
        <CardDescription>Git-backed PR/MR records (local merge/fork)</CardDescription>
      </CardHeader>
      <CardContent>
        <p v-if="loading" class="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 class="size-4 animate-spin" />
          Loading…
        </p>
        <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>
        <ul v-else-if="submissions.length" class="space-y-1">
          <li v-for="sub in submissions" :key="sub.id">
            <button
              type="button"
              class="w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors"
              :class="
                selectedId === sub.id
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:bg-muted/50'
              "
              @click="selectedId = sub.id"
            >
              <p class="font-medium leading-snug">{{ sub.title }}</p>
              <p class="text-xs text-muted-foreground">{{ sub.skillName }} · {{ sub.id }}</p>
            </button>
          </li>
        </ul>
        <p v-else class="text-sm text-muted-foreground">No submissions yet.</p>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>Review</CardTitle>
        <CardDescription v-if="detail">
          {{ detail.kind.toUpperCase() }} · {{ detail.status }}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p v-if="!selectedId" class="text-sm text-muted-foreground">Select a submission.</p>
        <p v-else-if="detailLoading" class="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 class="size-4 animate-spin" />
          Loading detail…
        </p>
        <template v-else-if="detail">
          <div class="space-y-3 text-sm">
            <h3 class="text-lg font-semibold">{{ detail.title }}</h3>
            <span
              class="inline-block rounded-md px-2 py-0.5 text-xs font-medium"
              :class="statusClass(detail.status)"
            >
              {{ detail.status }}
            </span>
            <dl class="grid gap-2 font-mono text-xs text-muted-foreground">
              <div><dt class="inline text-foreground">skill </dt>{{ detail.skillName }}</div>
              <div><dt class="inline text-foreground">branch </dt>{{ detail.branch }}</div>
              <div><dt class="inline text-foreground">base </dt>{{ detail.baseBranch }}</div>
              <div><dt class="inline text-foreground">head </dt>{{ detail.headCommitSha }}</div>
            </dl>
          </div>

          <div class="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
            <Button
              :disabled="!isLoggedIn || detail.status !== 'open' || actionLoading"
              @click="accept"
            >
              Accept (merge)
            </Button>
            <Button
              variant="outline"
              :disabled="!isLoggedIn || detail.status !== 'open' || actionLoading"
              @click="fork"
            >
              Fork
            </Button>
            <Button v-if="!isLoggedIn" variant="link" as-child>
              <RouterLink to="/login">Sign in to act as maintainer</RouterLink>
            </Button>
          </div>
          <p v-if="isLoggedIn && user" class="mt-2 text-xs text-muted-foreground">
            Signed in as {{ user.displayName }}
            <span v-if="user.roles?.length">({{ user.roles.join(', ') }})</span>
          </p>
          <p v-if="actionError" class="mt-2 text-sm text-destructive">{{ actionError }}</p>
          <p v-if="detail.status !== 'open'" class="mt-2 text-xs text-muted-foreground">
            Actions apply only while status is open.
          </p>
        </template>
      </CardContent>
    </Card>
  </div>
</template>
