<script setup lang="ts">
import type { SkillBlobResponse } from '@zoo-v5/contracts'
import { computed, ref, watch } from 'vue'
import { Loader2 } from '@lucide/vue'
import { fetchSkillBlob } from '@/api/skills'
import { isMarkdownBlob, renderMarkdown } from '@/lib/markdown'

const props = defineProps<{
  slug: string
  gitRef: string
  filePath: string | null
}>()

const blob = ref<SkillBlobResponse | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)

const renderedHtml = computed(() => {
  if (!blob.value || blob.value.encoding !== 'utf-8') return ''
  if (!isMarkdownBlob(blob.value.contentType, blob.value.language)) return ''
  return renderMarkdown(blob.value.content)
})

const isMarkdown = computed(() => blob.value && renderedHtml.value.length > 0)

watch(
  () => [props.slug, props.gitRef, props.filePath] as const,
  async ([slug, gitRef, filePath]) => {
    blob.value = null
    if (!filePath) return
    loading.value = true
    error.value = null
    try {
      blob.value = await fetchSkillBlob(slug, gitRef, filePath)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to load file'
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="flex h-full min-h-[420px] flex-col bg-background">
    <div
      v-if="!filePath"
      class="flex flex-1 items-center justify-center text-sm text-muted-foreground"
    >
      Select a file to preview
    </div>

    <template v-else>
      <div
        class="flex items-center justify-between gap-2 border-b border-border px-4 py-2 text-sm"
      >
        <span class="truncate font-mono text-xs">{{ filePath }}</span>
        <span v-if="blob" class="shrink-0 text-xs text-muted-foreground">
          {{ blob.contentType }}
          <template v-if="blob.truncated"> · truncated</template>
        </span>
      </div>

      <div class="min-h-0 flex-1 overflow-auto p-4">
        <p v-if="loading" class="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 class="size-4 animate-spin" />
          Loading file…
        </p>
        <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>
        <div
          v-else-if="isMarkdown"
          class="markdown-preview prose-sm max-w-none text-foreground"
          v-html="renderedHtml"
        />
        <pre
          v-else-if="blob"
          class="overflow-x-auto rounded-lg border border-border bg-muted/30 p-4 font-mono text-xs leading-relaxed"
        ><code>{{ blob.encoding === 'utf-8' ? blob.content : '[binary — base64]' }}</code></pre>
      </div>
    </template>
  </div>
</template>

<style scoped>
.markdown-preview :deep(h1) {
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 0.75rem;
}
.markdown-preview :deep(h2) {
  font-size: 1.25rem;
  font-weight: 600;
  margin-top: 1.25rem;
  margin-bottom: 0.5rem;
}
.markdown-preview :deep(p),
.markdown-preview :deep(li) {
  margin-bottom: 0.5rem;
  line-height: 1.6;
}
.markdown-preview :deep(code) {
  font-family: ui-monospace, monospace;
  font-size: 0.85em;
  background: var(--muted);
  padding: 0.1em 0.35em;
  border-radius: 0.25rem;
}
.markdown-preview :deep(pre) {
  overflow-x: auto;
  padding: 0.75rem;
  border-radius: 0.5rem;
  background: var(--muted);
  margin: 0.75rem 0;
}
.markdown-preview :deep(ul) {
  list-style: disc;
  padding-left: 1.25rem;
}
</style>
