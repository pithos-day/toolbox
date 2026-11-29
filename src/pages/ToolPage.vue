<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { findTool } from '../tools/registry';

const props = defineProps<{ id: string }>();
const tool = computed(() => findTool(props.id));
const body = computed(() => {
  const loader = tool.value?.component;
  return loader ? defineAsyncComponent(loader) : undefined;
});
</script>

<template>
  <div class="min-h-screen">
    <nav class="border-b border-border px-4 py-2 text-sm sm:px-6">
      <RouterLink to="/" class="text-muted hover:text-fg">&larr; Toolbox</RouterLink>
    </nav>
    <component :is="body" v-if="body" :key="id" />
    <main v-else class="mx-auto max-w-3xl px-4 py-10">
      <h1 v-if="tool" class="font-mincho text-3xl text-fg">{{ tool.name }}</h1>
      <p class="mt-4 rounded-xl border border-border bg-surface p-6 text-center">
        {{ tool ? 'このツールはまだ準備中です。' : 'ツールが見つかりません。' }}
      </p>
    </main>
  </div>
</template>
