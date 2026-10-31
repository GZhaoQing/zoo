<script setup lang="ts">
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
</script>

<template>
  <div class="min-h-svh bg-background text-foreground">
    <main class="mx-auto flex max-w-lg flex-col items-center justify-center gap-8 p-8">
      <Card class="w-full">
        <CardHeader>
          <CardTitle>shadcn-vue + Vite</CardTitle>
          <CardDescription>
            Vue 3, TypeScript, Tailwind CSS v4, and shadcn-vue are configured and ready.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p class="text-sm text-muted-foreground">
            This card and button come from the shadcn-vue registry with the default theme tokens.
          </p>
        </CardContent>
        <CardFooter>
          <Button>Get started</Button>
        </CardFooter>
      </Card>
    </main>
  </div>
</template>
