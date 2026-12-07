<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import NumberField from '../../components/NumberField.vue';
import {
  clampLength,
  generateDigits,
  lengthCookie,
  MAX_LENGTH,
  MIN_LENGTH,
  readLength,
} from './digits';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const buttonBase = `inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-sm disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`;
const button = `${buttonBase} border-border bg-raised text-fg hover:border-muted disabled:hover:border-border`;
const primaryButton = `${buttonBase} border-primary bg-primary font-bold text-(--color-base) hover:brightness-110 disabled:hover:brightness-100`;

const length = ref(readLength(document.cookie));
const digits = ref('');
const message = ref('');
const messageIsError = ref(false);

const effectiveLength = computed(() => clampLength(length.value));

watch(effectiveLength, (value) => {
  // Cookie Store API はまだ使えないブラウザがあるので、document.cookie に書く
  // biome-ignore lint/suspicious/noDocumentCookie: 文字列は lengthCookie で組み立てている
  document.cookie = lengthCookie(value);
});

async function copy(): Promise<void> {
  if (!digits.value) return;
  try {
    await navigator.clipboard.writeText(digits.value);
    message.value = 'クリップボードにコピーしました';
    messageIsError.value = false;
  } catch {
    message.value = 'クリップボードにコピーできませんでした';
    messageIsError.value = true;
  }
}

function generate(): void {
  digits.value = generateDigits(effectiveLength.value);
  void copy();
}

function step(delta: number): void {
  length.value = clampLength(effectiveLength.value + delta);
}
</script>

<template>
  <main class="mx-auto flex max-w-3xl flex-col gap-4 px-4 pt-4 pb-10 sm:px-6">
    <header class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <h1 class="font-mincho text-3xl text-fg">乱数作成</h1>
      <p class="text-sm text-muted">指定した桁数のランダムな数字を作り、クリップボードにコピーします。</p>
    </header>

    <form class="flex flex-wrap items-center gap-2" @submit.prevent="generate">
      <div class="flex items-center gap-1">
        <button
          type="button"
          :class="[button, 'w-9']"
          aria-label="1 桁減らす"
          :disabled="effectiveLength <= MIN_LENGTH"
          @click="step(-1)"
        >
          −
        </button>
        <NumberField v-model="length" class="w-32" label="桁数" :min="MIN_LENGTH" :max="MAX_LENGTH" unit="桁" />
        <button
          type="button"
          :class="[button, 'w-9']"
          aria-label="1 桁増やす"
          :disabled="effectiveLength >= MAX_LENGTH"
          @click="step(1)"
        >
          +
        </button>
      </div>
      <button type="submit" :class="[primaryButton, 'px-5']">作成してコピー</button>
    </form>

    <section class="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:p-6">
      <output
        class="min-h-12 font-mono text-4xl break-all text-fg tabular-nums"
        :class="{ 'text-subtle': !digits }"
        aria-live="polite"
      >
        {{ digits || '-'.repeat(Math.min(effectiveLength, 12)) }}
      </output>
      <div class="flex flex-wrap items-center gap-3">
        <button type="button" :class="[button, 'px-3']" :disabled="!digits" @click="copy">
          もう一度コピー
        </button>
        <p
          v-if="message"
          class="text-sm"
          :class="messageIsError ? 'text-danger' : 'text-success'"
          role="status"
        >
          {{ message }}
        </p>
      </div>
    </section>
  </main>
</template>
