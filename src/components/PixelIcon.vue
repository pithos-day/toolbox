<script setup lang="ts">
import { computed } from 'vue';
import manifest from '../assets/icons/manifest.json';

export type IconName = keyof typeof manifest;

const props = withDefaults(
  defineProps<{
    name: IconName;
    /** 表示倍率。整数にしてドットを揃える。 */
    scale?: number;
    active?: boolean;
  }>(),
  { scale: 2, active: false },
);

// アイコンは scripts/icons/generate.ts で生成する。コマを横に並べた PNG を CSS の steps() で再生する。
const sprites = import.meta.glob<string>('../assets/icons/*.png', {
  eager: true,
  import: 'default',
});

const spec = computed(() => manifest[props.name]);

const style = computed(() => {
  const { size, fps, frames, idle, intro, loop } = spec.value;
  const width = size * props.scale;
  const offset = (frame: number) => `${-frame * width}px`;
  const duration = (count: number) => `${count / fps}s`;
  return {
    width: `${width}px`,
    height: `${width}px`,
    backgroundImage: `url("${sprites[`../assets/icons/${props.name}.png`]}")`,
    backgroundSize: `${frames * width}px ${width}px`,
    backgroundPosition: `${offset(idle.start)} 0`,
    '--idle-from': offset(idle.start),
    '--idle-to': offset(idle.start + idle.count),
    '--idle-steps': idle.count,
    '--idle-duration': duration(idle.count),
    '--intro-from': offset(intro.start),
    '--intro-to': offset(intro.start + intro.count),
    '--intro-steps': intro.count,
    '--intro-duration': duration(intro.count),
    '--loop-from': offset(loop.start),
    '--loop-to': offset(loop.start + loop.count),
    '--loop-steps': loop.count,
    '--loop-duration': duration(loop.count),
  };
});

const state = computed(() => {
  const { idle, intro } = spec.value;
  if (props.active) return intro.count > 0 ? 'intro-loop' : 'loop';
  return idle.count > 1 ? 'idle' : 'still';
});
</script>

<template>
  <span class="pixel-icon" :class="state" :style="style" aria-hidden="true" />
</template>

<style scoped>
.pixel-icon {
  background-repeat: no-repeat;
  display: block;
  image-rendering: pixelated;
}

.idle {
  animation: idle var(--idle-duration) steps(var(--idle-steps)) infinite;
}

.loop {
  animation: loop var(--loop-duration) steps(var(--loop-steps)) infinite;
}

/* 蓋が開くなどの始まりを 1 回流してから、ループに入る */
.intro-loop {
  animation:
    intro var(--intro-duration) steps(var(--intro-steps)) forwards,
    loop var(--loop-duration) steps(var(--loop-steps)) var(--intro-duration) infinite;
}

@keyframes idle {
  from {
    background-position-x: var(--idle-from);
  }
  to {
    background-position-x: var(--idle-to);
  }
}

@keyframes intro {
  from {
    background-position-x: var(--intro-from);
  }
  to {
    background-position-x: var(--intro-to);
  }
}

@keyframes loop {
  from {
    background-position-x: var(--loop-from);
  }
  to {
    background-position-x: var(--loop-to);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pixel-icon {
    animation: none;
  }
}
</style>
