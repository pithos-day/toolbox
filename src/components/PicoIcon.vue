<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { type IconHandle, mountIcon } from '../icons/renderer';
import type { IconFactory } from '../icons/types';

const props = withDefaults(
  defineProps<{
    model: IconFactory;
    /** 内部の描画解像度（px）。低いほど粗くなる。 */
    resolution: number;
    /** 表示倍率。整数にしてドットを揃える。 */
    scale?: number;
    active?: boolean;
  }>(),
  { scale: 2, active: false },
);

const canvas = useTemplateRef('canvas');
let handle: IconHandle | undefined;

onMounted(() => {
  if (!canvas.value) return;
  handle = mountIcon(canvas.value, props.model);
  handle.setActive(props.active);
});

watch(
  () => props.active,
  (active) => handle?.setActive(active),
);

onBeforeUnmount(() => handle?.dispose());
</script>

<template>
  <canvas
    ref="canvas"
    class="pico-icon"
    :width="resolution"
    :height="resolution"
    :style="{ width: `${resolution * scale}px`, height: `${resolution * scale}px` }"
    aria-hidden="true"
  />
</template>

<style scoped>
.pico-icon {
  display: block;
  image-rendering: pixelated;
}
</style>
