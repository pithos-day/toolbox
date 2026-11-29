<script setup lang="ts">
import { ref } from 'vue';
import PixelIcon from '../components/PixelIcon.vue';
import SiteHeader from '../components/SiteHeader.vue';
import { tools } from '../tools/registry';

const activeId = ref<string>();

function deactivate(id: string): void {
  if (activeId.value === id) activeId.value = undefined;
}
</script>

<template>
  <div class="retro">
  <SiteHeader />
  <main class="page">
    <hr />
    <nav aria-label="ツール一覧">
      <ul class="launchpad">
        <li v-for="tool in tools" :key="tool.id">
          <RouterLink
            class="launchpad-item"
            :to="{ name: 'tool', params: { id: tool.id } }"
            @mouseenter="activeId = tool.id"
            @mouseleave="deactivate(tool.id)"
            @focus="activeId = tool.id"
            @blur="deactivate(tool.id)"
          >
            <PixelIcon :name="tool.icon" :active="activeId === tool.id" />
            <span class="launchpad-label">{{ tool.name }}</span>
          </RouterLink>
        </li>
      </ul>
    </nav>
  </main>
  <footer class="page site-footer">
    <hr />
    <small>&copy; 2026 pithos</small>
  </footer>
  </div>
</template>

<style scoped>
.site-footer {
  padding-bottom: 2rem;
  text-align: center;
}

.launchpad {
  display: grid;
  gap: 2rem 1rem;
  grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  list-style: none;
  margin: 2rem 0;
  padding: 0;
}

.launchpad-item {
  align-items: center;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.5rem;
  text-decoration: none;
}

.launchpad-label {
  font-family: var(--font-mincho);
  font-size: 1.15rem;
  text-shadow: 2px 2px 0 #0e1c4a;
}

.launchpad-item:hover .launchpad-label,
.launchpad-item:focus-visible .launchpad-label {
  color: #ffec27;
  text-decoration: underline;
}

.launchpad-item:focus-visible {
  outline: 2px dotted #ffec27;
  outline-offset: 2px;
}
</style>
