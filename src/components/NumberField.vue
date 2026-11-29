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
  <label class="flex flex-col gap-1 text-xs text-muted">
    {{ label }}
    <input
      type="number"
      class="min-h-10 w-full rounded-lg border border-border bg-sunken px-2.5 text-[1rem] text-fg tabular-nums focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40"
      :value="shown"
      :step="step"
      :min="min"
      :max="max"
      :disabled="disabled"
      @focus="draft = shown"
      @input="onInput"
      @blur="draft = undefined"
    />
  </label>
</template>
