<script setup lang="ts">
import { computed, ref } from 'vue';
import PicoIcon from '../components/PicoIcon.vue';
import SiteHeader from '../components/SiteHeader.vue';
import { findTool } from '../tools/registry';

const props = defineProps<{ id: string }>();
const tool = computed(() => findTool(props.id));
const hovered = ref(false);
</script>

<template>
  <SiteHeader compact />
  <main class="page">
    <hr />
    <template v-if="tool">
      <div class="tool-heading">
        <div @mouseenter="hovered = true" @mouseleave="hovered = false">
          <PicoIcon :key="tool.id" :model="tool.icon" :resolution="48" :scale="2" :active="hovered" />
        </div>
        <h2>{{ tool.name }}</h2>
      </div>
      <p class="under-construction">このページは工事中です。</p>
    </template>
    <p v-else class="under-construction">ツールが見つかりません。</p>
    <p><RouterLink to="/">&laquo; Toolbox に戻る</RouterLink></p>
  </main>
</template>

<style scoped>
.tool-heading {
  align-items: center;
  display: flex;
  gap: 0.75rem;
}

.tool-heading h2 {
  font-size: 2.25rem;
  font-style: italic;
  margin: 0;
  text-shadow: 2px 2px 0 #0e1c4a;
}

.under-construction {
  background: #c0c0c0;
  border: 3px outset #e0e0e0;
  color: #000000;
  margin: 2rem 0;
  padding: 1rem;
  text-align: center;
}
</style>
