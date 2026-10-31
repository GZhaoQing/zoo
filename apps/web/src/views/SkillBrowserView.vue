<script setup lang="ts">
import type { SkillSummary } from '@zoo-v5/contracts'
import { ArrowLeft, Loader2 } from '@lucide/vue'
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Button } from '@/components/ui/button'
import FilePreviewPanel from '@/components/skill/FilePreviewPanel.vue'
import SkillFileTree from '@/components/skill/SkillFileTree.vue'
import { fetchSkill } from '@/api/skills'

const props = defineProps<{ slug: string }>()

const skill = ref<SkillSummary | null>(null)
const error = ref<string | null>(null)
const loading = ref(true)
const selectedFile = ref<string | null>(null)

onMounted(async () => {
  loading.value = true
  error.value = null
  try {
    const s = await fetchSkill(props.slug)
    if (!s) {
      error.value = 'Skill not found'
      return
    }
    skill.value = s
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load skill'
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="flex min-h-[calc(100svh-57px)] flex-col">
    <div class="border-b border-border px-4 py-3">
      <Button variant="ghost" size="sm" class="mb-2 -ml-2 gap-1" as-child>
        <RouterLink to="/">
          <ArrowLeft class="size-4" />
          Skills
        </RouterLink>
      </Button>

      <p v-if="loading" class="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 class="size-4 animate-spin" />
        Loading skill…
      </p>
      <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>
      <div v-else-if="skill">
        <h2 class="text-lg font-semibold">{{ skill.name }}</h2>
        <p class="text-sm text-muted-foreground">{{ skill.description }}</p>
        <p class="mt-1 font-mono text-xs text-muted-foreground">{{ skill.gitRef }}</p>
      </div>
    </div>

    <div
      v-if="skill"
      class="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(220px,280px)_1fr]"
    >
      <SkillFileTree
        :slug="skill.slug"
        :git-ref="skill.gitRef"
        @select-file="selectedFile = $event"
      />
      <FilePreviewPanel
        :slug="skill.slug"
        :git-ref="skill.gitRef"
        :file-path="selectedFile"
      />
    </div>
  </div>
</template>
