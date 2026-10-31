<script setup lang="ts">
import type { SkillTreeEntry } from '@zoo-v5/contracts'
import { Folder, File, ChevronRight, Loader2 } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { fetchSkillTree } from '@/api/skills'

const props = defineProps<{
  slug: string
  gitRef: string
}>()

const emit = defineEmits<{
  selectFile: [path: string]
}>()

const currentPath = ref('')
const entries = ref<SkillTreeEntry[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

const breadcrumbs = computed(() => {
  if (!currentPath.value) return []
  return currentPath.value.split('/')
})

async function loadTree(path: string) {
  loading.value = true
  error.value = null
  try {
    const data = await fetchSkillTree(props.slug, props.gitRef, path)
    entries.value = data.entries
    currentPath.value = data.path
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load tree'
    entries.value = []
  } finally {
    loading.value = false
  }
}

function openDir(name: string) {
  const next = currentPath.value ? `${currentPath.value}/${name}` : name
  loadTree(next)
}

function goToRoot() {
  loadTree('')
}

function goToCrumb(index: number) {
  if (index < 0) {
    goToRoot()
    return
  }
  const parts = breadcrumbs.value.slice(0, index + 1)
  loadTree(parts.join('/'))
}

watch(
  () => [props.slug, props.gitRef] as const,
  () => {
    goToRoot()
  },
  { immediate: true },
)
</script>

<template>
  <div class="flex h-full flex-col border-r border-border bg-muted/20">
    <div class="border-b border-border px-3 py-2 text-xs text-muted-foreground">
      <button type="button" class="hover:text-foreground" @click="goToRoot">root</button>
      <template v-for="(part, i) in breadcrumbs" :key="i">
        <ChevronRight class="mx-0.5 inline size-3" />
        <button type="button" class="hover:text-foreground" @click="goToCrumb(i)">
          {{ part }}
        </button>
      </template>
    </div>

    <div class="min-h-0 flex-1 overflow-auto p-2">
      <p v-if="loading" class="flex items-center gap-2 px-2 py-4 text-sm text-muted-foreground">
        <Loader2 class="size-4 animate-spin" />
        Loading…
      </p>
      <p v-else-if="error" class="px-2 py-2 text-sm text-destructive">{{ error }}</p>
      <ul v-else class="space-y-0.5">
        <li v-for="entry in entries" :key="entry.path">
          <Button
            v-if="entry.type === 'dir'"
            variant="ghost"
            class="h-8 w-full justify-start gap-2 px-2 font-normal"
            @click="openDir(entry.name)"
          >
            <Folder class="size-4 shrink-0 text-muted-foreground" />
            <span class="truncate">{{ entry.name }}</span>
          </Button>
          <Button
            v-else
            variant="ghost"
            class="h-8 w-full justify-start gap-2 px-2 font-normal"
            @click="emit('selectFile', entry.path)"
          >
            <File class="size-4 shrink-0 text-muted-foreground" />
            <span class="truncate">{{ entry.name }}</span>
          </Button>
        </li>
      </ul>
    </div>
  </div>
</template>
