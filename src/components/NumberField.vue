<script setup lang="ts">
import { computed, ref } from 'vue';

/**
 * 数値の入力欄。入力中は打った文字をそのまま残し（「1.」で小数点が消えないように）、
 * 外から値が変わったら、フォーカスがない時だけ表示を更新する。
 */
const props = withDefaults(
  defineProps<{
    label: string;
    modelValue: number | undefined;
    step?: number;
    min?: number;
    max?: number;
    /** 表示する小数の桁数 */
    digits?: number;
    /** 入力欄の右に添える単位（px、% など） */
    unit?: string;
    disabled?: boolean;
  }>(),
  { step: 1, digits: 0, disabled: false },
);

const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

const draft = ref<string>();
const shown = computed(() => {
  if (draft.value !== undefined) return draft.value;
  if (props.modelValue === undefined) return '';
  const factor = 10 ** props.digits;
  return String(Math.round(props.modelValue * factor) / factor);
});

function onInput(event: Event): void {
  const text = (event.target as HTMLInputElement).value;
  draft.value = text;
  const value = Number.parseFloat(text);
  if (Number.isFinite(value)) emit('update:modelValue', value);
}
</script>

<template>
  <label
    class="flex min-h-9 items-center rounded-lg border border-border bg-sunken text-xs text-muted focus-within:border-primary has-disabled:opacity-40"
  >
    <span class="shrink-0 pl-2.5 select-none">{{ label }}</span>
    <input
      type="number"
      class="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-right text-[1rem] text-fg sm:text-sm tabular-nums outline-none"
      :value="shown"
      :step="step"
      :min="min"
      :max="max"
      :disabled="disabled"
      @focus="draft = shown"
      @input="onInput"
      @blur="draft = undefined"
    />
    <span v-if="unit" class="shrink-0 pr-2.5 select-none">{{ unit }}</span>
  </label>
</template>
