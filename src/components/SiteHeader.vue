<script setup lang="ts">
import { ref } from 'vue';
import { createToolbox } from '../icons/models/toolbox';
import PicoIcon from './PicoIcon.vue';

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false });

const hovered = ref(false);
</script>

<template>
  <header class="site-header" :class="{ compact }">
    <component :is="compact ? 'RouterLink' : 'div'" class="site-title-link" :to="compact ? '/' : undefined">
      <h1 class="site-title">Toolbox</h1>
    </component>
    <div
      class="site-logo"
      @mouseenter="hovered = true"
      @mouseleave="hovered = false"
    >
      <PicoIcon :model="createToolbox" :resolution="compact ? 48 : 80" :scale="2" :active="hovered" />
    </div>
  </header>
</template>

<style scoped>
.site-header {
  align-items: center;
  display: flex;
  gap: 0.5rem;
  justify-content: center;
  padding: 1.5rem 1rem 0.5rem;
}

.site-title-link {
  color: inherit;
  text-decoration: none;
}

.site-title {
  color: #fff6c8;
  font-family: "Times New Roman", Times, serif;
  font-size: clamp(3.5rem, 12vw, 6.5rem);
  font-style: italic;
  font-weight: bold;
  letter-spacing: 0.02em;
  line-height: 1;
  margin: 0;
  text-shadow:
    4px 4px 0 #0e1c4a,
    -1px -1px 0 #0e1c4a,
    1px -1px 0 #0e1c4a,
    -1px 1px 0 #0e1c4a;
}

.compact .site-title {
  font-size: 3rem;
}

.site-logo {
  flex: none;
}
</style>
