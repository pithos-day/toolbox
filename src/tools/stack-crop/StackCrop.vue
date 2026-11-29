<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue';
import NumberField from '../../components/NumberField.vue';
import {
  clamp,
  fullRect,
  type Handle,
  handlePoints,
  hitTest,
  moveRect,
  overlapRect,
  type Placement,
  type Point,
  type Rect,
  rectFromCorners,
  resizeRect,
} from './geometry';
import {
  applyPlacement,
  canvasToBlob,
  cropFileName,
  downloadBlob,
  drawPlaced,
  type ExportFormat,
  type Layer,
  loadImageFile,
  renderCrop,
} from './render';
import { sampleLayers } from './sample';

type Slot = 'a' | 'b';
type Mode = 'move' | 'crop' | 'both';

const MODES: { value: Mode; label: string }[] = [
  { value: 'move', label: 'Bを動かす' },
  { value: 'crop', label: '枠を動かす' },
  { value: 'both', label: '両方動かす' },
];
const ZOOMS = [
  { value: 'fit', label: '全体' },
  { value: '0.5', label: '50%' },
  { value: '1', label: '100%' },
  { value: '2', label: '200%' },
  { value: '4', label: '400%' },
  { value: '8', label: '800%' },
];
const CURSORS: Record<Handle | 'inside', string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  inside: 'move',
};
const PREVIEW_WIDTH = 280;
const PREVIEW_HEIGHT = 118;

const button =
  'min-h-10 cursor-pointer rounded-lg border border-border bg-raised px-3 text-sm text-fg hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40';
const group = 'rounded-xl border border-border bg-surface p-4';
const heading = 'mb-2.5 text-sm font-bold text-fg';

// --- 状態 ---

const layers = reactive({ a: shallowRef<Layer>(), b: shallowRef<Layer>() });
const usingSample = ref(false);
/** B を A の上に置いたことがあるか。B を先に読み込んだ時は、A が来てから中央に置く。 */
const placed = ref(false);
const placement = reactive<Placement>({ cx: 0, cy: 0, scale: 1, rotation: 0, flip: false });
const crop = ref<Rect>({ x: 0, y: 0, w: 1, h: 1 });
const opacity = ref(50);
const difference = ref(false);
const hideB = ref(false);
const mode = ref<Mode>('move');
const zoomChoice = ref('fit');
const format = ref<ExportFormat>('png');
const quality = ref(92);
const native = ref(false);
const message = ref('');

const stage = useTemplateRef('stage');
const canvas = useTemplateRef('canvas');
const previews: Record<Slot, HTMLCanvasElement | undefined> = { a: undefined, b: undefined };
const stageWidth = ref(0);
const viewportHeight = ref(window.innerHeight);
const cursor = ref('default');
const draggingOver = ref<Slot | 'stage'>();

const sizeA = computed(() => layers.a?.size);
const ready = computed(() => Boolean(layers.a && layers.b));

const zoom = computed(() => {
  const size = sizeA.value;
  if (!size) return 1;
  if (zoomChoice.value !== 'fit') return Number(zoomChoice.value);
  const fit = Math.min(
    (stageWidth.value - 2) / size.width,
    (viewportHeight.value * 0.76 - 26) / size.height,
    8,
  );
  return fit > 0 ? fit : 1;
});

const canvasStyle = computed(() => {
  const size = sizeA.value;
  if (!size) return { width: '0', height: '0' };
  return {
    width: `${size.width * zoom.value}px`,
    height: `${size.height * zoom.value}px`,
    imageRendering: zoom.value >= 2 ? ('pixelated' as const) : ('auto' as const),
    cursor: cursor.value,
  };
});

/** 書き出しの倍率。B を元の解像度で書き出す時は、拡大率の分だけ戻す。 */
function exportFactor(slot: Slot): number {
  return slot === 'b' && native.value ? 1 / placement.scale : 1;
}

function exportSize(slot: Slot): string {
  if (!layers.a || !layers[slot]) return '—';
  const factor = exportFactor(slot);
  return `${Math.round(crop.value.w * factor)}×${Math.round(crop.value.h * factor)}`;
}

// --- 画像の読み込み ---

function resetPlacement(): void {
  const a = layers.a;
  if (!a || !layers.b) return;
  Object.assign(placement, {
    cx: a.size.width / 2,
    cy: a.size.height / 2,
    scale: 1,
    rotation: 0,
    flip: false,
  });
  placed.value = true;
}

function setLayer(slot: Slot, layer: Layer): void {
  if (usingSample.value) {
    usingSample.value = false;
    layers.a = undefined;
    layers.b = undefined;
    placed.value = false;
  }
  layers[slot] = layer;
  if (slot === 'a') crop.value = fullRect(layer.size);
  if (slot === 'b' || !placed.value) resetPlacement();
  message.value = '';
}

async function loadInto(files: File[], slots: Slot[]): Promise<void> {
  const images = files.filter((file) => file.type.startsWith('image/'));
  if (images.length === 0) {
    message.value = '画像ファイルを選んでください';
    return;
  }
  try {
    const loaded = await Promise.all(images.slice(0, slots.length).map(loadImageFile));
    loaded.forEach((layer, index) => {
      const slot = slots[index];
      if (slot) setLayer(slot, layer);
    });
  } catch (error) {
    message.value = error instanceof Error ? error.message : String(error);
  }
}

/** 1 枚だけ来た時は、A がなければ A、あれば B に入れる。 */
function nextSlot(): Slot {
  return !layers.a || usingSample.value ? 'a' : 'b';
}

function onFileInput(event: Event, slot: Slot): void {
  const input = event.target as HTMLInputElement;
  void loadInto([...(input.files ?? [])], [slot]);
  input.value = '';
}

function onSlotDrop(event: DragEvent, slot: Slot): void {
  draggingOver.value = undefined;
  void loadInto([...(event.dataTransfer?.files ?? [])], [slot]);
}

function onStageDrop(event: DragEvent): void {
  draggingOver.value = undefined;
  const files = [...(event.dataTransfer?.files ?? [])].filter((file) =>
    file.type.startsWith('image/'),
  );
  void loadInto(files, files.length >= 2 ? ['a', 'b'] : [nextSlot()]);
}

function onPaste(event: ClipboardEvent): void {
  const item = [...(event.clipboardData?.items ?? [])].find((entry) =>
    entry.type.startsWith('image/'),
  );
  const file = item?.getAsFile();
  if (file) void loadInto([file], [nextSlot()]);
}

function swap(): void {
  if (!layers.a && !layers.b) return;
  [layers.a, layers.b] = [layers.b, layers.a];
  if (layers.a) crop.value = fullRect(layers.a.size);
  placed.value = false;
  resetPlacement();
}

// --- 描画 ---

let frame = 0;
let colors = { frame: '#e5bf00', outline: '#1fb0ff' };

function requestDraw(): void {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    draw();
  });
}

function draw(): void {
  drawPreviews();
  const ctx = canvas.value?.getContext('2d');
  const a = layers.a;
  if (!ctx || !a) return;
  const { width, height } = a.size;
  const px = 1 / zoom.value;
  const c = crop.value;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(a.image, 0, 0);

  const b = layers.b;
  if (b && !hideB.value) {
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = difference.value ? 1 : opacity.value / 100;
    ctx.globalCompositeOperation = difference.value ? 'difference' : 'source-over';
    drawPlaced(ctx, b, placement);
    ctx.restore();
  }

  ctx.save();
  // 枠の外を暗くする
  ctx.fillStyle = 'rgba(10, 12, 16, 0.5)';
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.rect(c.x, c.y, c.w, c.h);
  ctx.fill('evenodd');
  ctx.lineWidth = 3.5 * px;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.strokeRect(c.x, c.y, c.w, c.h);
  ctx.lineWidth = 1.5 * px;
  ctx.strokeStyle = colors.frame;
  ctx.strokeRect(c.x, c.y, c.w, c.h);

  if (mode.value === 'crop') {
    // 三分割線とハンドル
    ctx.lineWidth = px;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    for (const f of [1 / 3, 2 / 3]) {
      ctx.moveTo(c.x + c.w * f, c.y);
      ctx.lineTo(c.x + c.w * f, c.y + c.h);
      ctx.moveTo(c.x, c.y + c.h * f);
      ctx.lineTo(c.x + c.w, c.y + c.h * f);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    const size = 10 * px;
    for (const { x, y } of Object.values(handlePoints(c))) {
      ctx.fillStyle = '#101418';
      ctx.fillRect(x - size / 2 - px, y - size / 2 - px, size + 2 * px, size + 2 * px);
      ctx.fillStyle = colors.frame;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  } else if (b && !hideB.value) {
    // B の輪郭を点線で示す
    applyPlacement(ctx, placement);
    const line = px / placement.scale;
    ctx.lineWidth = 1.5 * line;
    ctx.setLineDash([6 * line, 5 * line]);
    ctx.strokeStyle = colors.outline;
    ctx.strokeRect(-b.size.width / 2, -b.size.height / 2, b.size.width, b.size.height);
  }
  ctx.restore();
}

function setPreview(slot: Slot, element: unknown): void {
  previews[slot] = element instanceof HTMLCanvasElement ? element : undefined;
}

function drawPreviews(): void {
  for (const slot of ['a', 'b'] as const) {
    const target = previews[slot];
    if (!target) continue;
    const layer = layers[slot];
    if (!layers.a || !layer) {
      target.width = 1;
      target.height = 1;
      continue;
    }
    const factor = Math.min(
      exportFactor(slot),
      PREVIEW_WIDTH / crop.value.w,
      PREVIEW_HEIGHT / crop.value.h,
    );
    renderCrop(
      layer,
      { crop: crop.value, factor, format: format.value, ...(slot === 'b' ? { placement } : {}) },
      target,
    );
  }
}

watch(
  () => [
    layers.a,
    layers.b,
    { ...placement },
    crop.value,
    opacity.value,
    difference.value,
    hideB.value,
    mode.value,
    zoom.value,
    format.value,
    native.value,
  ],
  async () => {
    // canvas の大きさが変わると中身が消えるので、DOM の更新を待ってから描く
    await nextTick();
    requestDraw();
  },
);

// --- キャンバスの操作 ---

type Drag =
  | { kind: 'b'; start: Point; cx: number; cy: number }
  | { kind: 'both'; start: Point; cx: number; cy: number; crop: Rect }
  | { kind: 'move-crop'; start: Point; crop: Rect }
  | { kind: 'resize'; start: Point; crop: Rect; handle: Handle }
  | { kind: 'new'; start: Point };

let drag: Drag | undefined;

function toImage(event: PointerEvent): Point {
  const target = canvas.value;
  if (!target) return { x: 0, y: 0 };
  const rect = target.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * target.width) / rect.width,
    y: ((event.clientY - rect.top) * target.height) / rect.height,
  };
}

function warnIfFullFrame(): void {
  const a = sizeA.value;
  if (a && crop.value.w >= a.width && crop.value.h >= a.height) {
    message.value = '枠が画像全体なので動かせません。先に「枠を動かす」で範囲を小さくしてください';
  }
}

/** 枠を画像 A の内側で動かし、B も枠と同じだけ動かして位置関係を保つ。 */
function moveBoth(from: Rect, cx: number, cy: number, dx: number, dy: number): void {
  const a = sizeA.value;
  if (!a) return;
  const moved = moveRect(from, dx, dy, a);
  crop.value = moved;
  placement.cx = cx + (moved.x - from.x);
  placement.cy = cy + (moved.y - from.y);
}

function onPointerDown(event: PointerEvent): void {
  const a = sizeA.value;
  if (!a || !canvas.value) return;
  canvas.value.focus();
  const start = toImage(event);
  if (mode.value === 'move') {
    if (!layers.b) return;
    drag = { kind: 'b', start, cx: placement.cx, cy: placement.cy };
  } else if (mode.value === 'both') {
    drag = { kind: 'both', start, cx: placement.cx, cy: placement.cy, crop: { ...crop.value } };
    warnIfFullFrame();
  } else {
    const hit = hitTest(crop.value, start, 12 / zoom.value);
    if (hit === 'inside') drag = { kind: 'move-crop', start, crop: { ...crop.value } };
    else if (hit) drag = { kind: 'resize', start, crop: { ...crop.value }, handle: hit };
    else drag = { kind: 'new', start };
  }
  canvas.value.setPointerCapture(event.pointerId);
}

function onPointerMove(event: PointerEvent): void {
  const a = sizeA.value;
  if (!a) return;
  const p = toImage(event);
  if (!drag) {
    if (mode.value === 'move') cursor.value = layers.b ? 'grab' : 'default';
    else if (mode.value === 'both') cursor.value = 'move';
    else {
      const hit = hitTest(crop.value, p, 12 / zoom.value);
      cursor.value = hit ? CURSORS[hit] : 'crosshair';
    }
    return;
  }
  const dx = p.x - drag.start.x;
  const dy = p.y - drag.start.y;
  switch (drag.kind) {
    case 'b':
      placement.cx = drag.cx + dx;
      placement.cy = drag.cy + dy;
      cursor.value = 'grabbing';
      break;
    case 'both':
      moveBoth(drag.crop, drag.cx, drag.cy, dx, dy);
      break;
    case 'move-crop':
      crop.value = moveRect(drag.crop, dx, dy, a);
      break;
    case 'resize':
      crop.value = resizeRect(drag.crop, drag.handle, dx, dy, a);
      break;
    case 'new':
      crop.value = rectFromCorners(drag.start.x, drag.start.y, p.x, p.y, a);
      break;
  }
}

function endDrag(): void {
  drag = undefined;
}

function setMode(next: Mode): void {
  mode.value = next;
  message.value = '';
}

function onKeyDown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest('input, select, textarea') || !sizeA.value) return;
  const nextMode = ({ '1': 'move', '2': 'crop', '3': 'both' } as const)[
    event.key as '1' | '2' | '3'
  ];
  if (nextMode) {
    setMode(nextMode);
    return;
  }
  const arrows: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const direction = arrows[event.key];
  if (!direction) return;
  event.preventDefault();
  const step = event.shiftKey ? 10 : 1;
  const [dx, dy] = [direction[0] * step, direction[1] * step];
  if (mode.value === 'move') {
    if (!layers.b) return;
    placement.cx += dx;
    placement.cy += dy;
  } else if (mode.value === 'both') {
    warnIfFullFrame();
    moveBoth({ ...crop.value }, placement.cx, placement.cy, dx, dy);
  } else {
    crop.value = moveRect(crop.value, dx, dy, sizeA.value);
  }
}

// --- 入力欄 ---

const bLeft = computed({
  get: () => (layers.b ? placement.cx - (layers.b.size.width * placement.scale) / 2 : undefined),
  set: (value) => {
    if (layers.b && value !== undefined)
      placement.cx = value + (layers.b.size.width * placement.scale) / 2;
  },
});
const bTop = computed({
  get: () => (layers.b ? placement.cy - (layers.b.size.height * placement.scale) / 2 : undefined),
  set: (value) => {
    if (layers.b && value !== undefined)
      placement.cy = value + (layers.b.size.height * placement.scale) / 2;
  },
});
const bScale = computed({
  get: () => (layers.b ? placement.scale * 100 : undefined),
  set: (value) => {
    if (value !== undefined && value > 0) placement.scale = value / 100;
  },
});
const bRotation = computed({
  get: () => (layers.b ? placement.rotation : undefined),
  set: (value) => {
    if (value !== undefined) placement.rotation = value;
  },
});

function setCropField(field: keyof Rect, value: number): void {
  const a = sizeA.value;
  if (!a) return;
  const next = { ...crop.value, [field]: value };
  crop.value = rectFromCorners(next.x, next.y, next.x + next.w, next.y + next.h, a);
}

function centerB(): void {
  const a = sizeA.value;
  if (!a || !layers.b) return;
  placement.cx = a.width / 2;
  placement.cy = a.height / 2;
}

function fitBToWidth(): void {
  if (layers.a && layers.b) placement.scale = layers.a.size.width / layers.b.size.width;
}

function cropAll(): void {
  if (sizeA.value) crop.value = fullRect(sizeA.value);
}

function cropOverlap(): void {
  if (!layers.a || !layers.b) return;
  const overlap = overlapRect(placement, layers.b.size, layers.a.size);
  if (overlap) crop.value = overlap;
  else message.value = 'A と B が重なっていません';
}

// --- 書き出し ---

async function save(slot: Slot): Promise<void> {
  const layer = layers[slot];
  if (!layers.a || !layer) return;
  const output = renderCrop(layer, {
    crop: crop.value,
    factor: exportFactor(slot),
    format: format.value,
    ...(slot === 'b' ? { placement } : {}),
  });
  const blob = await canvasToBlob(output, format.value, clamp(quality.value, 10, 100) / 100);
  if (!blob) {
    message.value = '画像を作れませんでした。範囲を小さくして試してください';
    return;
  }
  const name = cropFileName(layer.name, blob);
  downloadBlob(blob, name);
  message.value = `${name} を保存しました`;
}

async function saveBoth(): Promise<void> {
  await save('a');
  await save('b');
  message.value = '2 枚とも保存しました';
}

// --- 起動と後片付け ---

let observer: ResizeObserver | undefined;
const onResize = () => {
  viewportHeight.value = window.innerHeight;
};

onMounted(() => {
  const style = getComputedStyle(document.documentElement);
  colors = {
    frame: style.getPropertyValue('--color-warning').trim() || colors.frame,
    outline: style.getPropertyValue('--color-primary').trim() || colors.outline,
  };
  if (stage.value) {
    observer = new ResizeObserver(([entry]) => {
      if (entry) stageWidth.value = entry.contentRect.width;
    });
    observer.observe(stage.value);
  }
  window.addEventListener('resize', onResize);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('paste', onPaste);

  // 起動時は見本の画像で、使っている途中の状態にする
  const sample = sampleLayers();
  layers.a = sample.a;
  layers.b = sample.b;
  usingSample.value = true;
  resetPlacement();
  crop.value = { x: 160, y: 120, w: 640, h: 420 };
});

onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener('resize', onResize);
  document.removeEventListener('keydown', onKeyDown);
  document.removeEventListener('paste', onPaste);
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div class="mx-auto max-w-[1600px] px-4 pb-8 sm:px-6">
    <header class="flex flex-wrap items-baseline gap-x-5 gap-y-1 pt-5 pb-2">
      <h1 class="font-mincho text-3xl text-fg">重ねてクロップ</h1>
      <p class="text-sm text-muted">
        2枚を重ねて位置を合わせ、同じ範囲で両方を切り抜いて保存します。画像はこのブラウザの中だけで処理されます。
      </p>
    </header>

    <div class="grid gap-5 pt-3 min-[900px]:grid-cols-[minmax(0,1fr)_340px]">
      <section class="min-w-0">
        <div class="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
          <div class="inline-flex rounded-lg border border-border bg-surface p-0.5" role="group" aria-label="操作">
            <button
              v-for="item in MODES"
              :key="item.value"
              type="button"
              class="min-h-9 cursor-pointer rounded-md px-3.5 text-sm focus-visible:outline-2 focus-visible:outline-primary"
              :class="mode === item.value ? 'bg-fg font-bold text-(--color-base)' : 'text-fg hover:bg-raised'"
              :aria-pressed="mode === item.value"
              @click="setMode(item.value)"
            >
              {{ item.label }}
            </button>
          </div>
          <label class="flex items-center gap-1.5 text-sm text-muted">
            表示
            <select
              v-model="zoomChoice"
              class="min-h-9 rounded-lg border border-border bg-sunken px-2 text-fg focus-visible:outline-2 focus-visible:outline-primary"
            >
              <option v-for="item in ZOOMS" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <span v-if="layers.a" class="text-sm text-muted tabular-nums">{{ Math.round(zoom * 100) }}%</span>
          <span class="text-xs text-subtle">矢印キーで1px、Shift+矢印で10px移動 ・ 1／2／3 キーで切替</span>
        </div>

        <div
          ref="stage"
          class="checker relative grid max-h-[76vh] min-h-80 place-items-center overflow-auto rounded-xl border border-border p-3"
          :class="{ 'outline-3 -outline-offset-6 outline-dashed outline-warning': draggingOver === 'stage' }"
          @dragover.prevent="draggingOver = 'stage'"
          @dragleave="draggingOver = undefined"
          @drop.prevent="onStageDrop"
        >
          <canvas
            v-show="layers.a"
            ref="canvas"
            class="block touch-none shadow-[0_8px_30px_rgba(0,0,0,0.35)] focus-visible:outline-2 focus-visible:outline-primary"
            tabindex="0"
            aria-label="重ね合わせキャンバス"
            :width="sizeA?.width ?? 0"
            :height="sizeA?.height ?? 0"
            :style="canvasStyle"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="endDrag"
            @pointercancel="endDrag"
          />
          <p v-if="!layers.a" class="px-4 py-10 text-center text-muted">
            ここに画像をドロップ（2枚同時なら1枚目がA、2枚目がB）
          </p>
        </div>
        <p v-if="usingSample" class="mx-0.5 mt-2 text-xs text-muted">
          見本の画像を表示中です。自分の画像を読み込むと置き換わります。
        </p>
      </section>

      <aside class="flex flex-col gap-3.5">
        <div :class="group">
          <h2 :class="heading">画像</h2>
          <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2">
            <label
              v-for="slot in ['a', 'b'] as const"
              :key="slot"
              :class="[
                'flex min-h-16 cursor-pointer flex-col gap-0.5 rounded-lg border-[1.5px] border-dashed bg-sunken p-2.5 hover:border-fg focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary',
                draggingOver === slot ? 'border-fg' : 'border-border',
                slot === 'b' ? 'order-3' : '',
              ]"
              @dragover.prevent.stop="draggingOver = slot"
              @dragleave="draggingOver = undefined"
              @drop.prevent.stop="onSlotDrop($event, slot)"
            >
              <input type="file" accept="image/*" class="sr-only" @change="onFileInput($event, slot)" />
              <b class="text-sm text-fg">{{ slot === 'a' ? 'A　基準' : 'B　重ねる' }}</b>
              <template v-if="layers[slot]">
                <span class="truncate text-xs text-muted" :title="layers[slot]?.name">{{ layers[slot]?.name }}</span>
                <span class="text-xs text-subtle tabular-nums">
                  {{ layers[slot]?.size.width }}×{{ layers[slot]?.size.height }}
                </span>
              </template>
              <span v-else class="text-xs text-muted">クリックまたはドロップ</span>
            </label>
            <button
              type="button"
              :class="[button, 'order-2 w-11 self-center px-0']"
              title="AとBを入れ替え"
              aria-label="AとBを入れ替え"
              @click="swap"
            >
              ⇄
            </button>
          </div>
        </div>

        <div :class="group">
          <h2 :class="heading">B の重ね方</h2>
          <label class="my-1.5 grid grid-cols-[5.5em_minmax(0,1fr)_3.5em] items-center gap-2 text-sm">
            不透明度
            <input v-model.number="opacity" type="range" min="0" max="100" class="w-full accent-primary" />
            <output class="text-right tabular-nums">{{ opacity }}%</output>
          </label>
          <label class="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
            <input v-model="difference" type="checkbox" class="size-4.5 accent-primary" />
            差分で表示（一致すると黒くなる）
          </label>
          <label class="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
            <input v-model="hideB" type="checkbox" class="size-4.5 accent-primary" />
            B を隠す
          </label>
          <div class="my-1.5 grid grid-cols-2 gap-2">
            <NumberField v-model="bLeft" label="位置 X（px）" :digits="1" :disabled="!layers.b" />
            <NumberField v-model="bTop" label="位置 Y（px）" :digits="1" :disabled="!layers.b" />
            <NumberField v-model="bScale" label="拡大率（%）" :step="0.1" :min="1" :digits="1" :disabled="!layers.b" />
            <NumberField v-model="bRotation" label="回転（°）" :step="0.1" :digits="1" :disabled="!layers.b" />
          </div>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              :class="[button, placement.flip && 'border-fg bg-fg font-bold text-(--color-base)']"
              :aria-pressed="placement.flip"
              :disabled="!layers.b"
              @click="placement.flip = !placement.flip"
            >
              左右反転
            </button>
            <button type="button" :class="button" :disabled="!ready" @click="centerB">中央に置く</button>
            <button type="button" :class="button" :disabled="!ready" @click="fitBToWidth">A の幅に合わせる</button>
            <button type="button" :class="button" :disabled="!ready" @click="resetPlacement">B をリセット</button>
          </div>
        </div>

        <div :class="group">
          <h2 :class="heading">切り抜く範囲（A の座標）</h2>
          <div class="my-1.5 grid grid-cols-2 gap-2">
            <NumberField
              label="X"
              :model-value="crop.x"
              :min="0"
              :disabled="!layers.a"
              @update:model-value="setCropField('x', $event)"
            />
            <NumberField
              label="Y"
              :model-value="crop.y"
              :min="0"
              :disabled="!layers.a"
              @update:model-value="setCropField('y', $event)"
            />
            <NumberField
              label="幅"
              :model-value="crop.w"
              :min="1"
              :disabled="!layers.a"
              @update:model-value="setCropField('w', $event)"
            />
            <NumberField
              label="高さ"
              :model-value="crop.h"
              :min="1"
              :disabled="!layers.a"
              @update:model-value="setCropField('h', $event)"
            />
          </div>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <button type="button" :class="button" :disabled="!layers.a" @click="cropAll">画像全体</button>
            <button type="button" :class="button" :disabled="!ready" @click="cropOverlap">A と B が重なる部分</button>
          </div>
        </div>

        <div :class="group">
          <h2 :class="heading">書き出し</h2>
          <div class="mt-1 mb-1.5 grid grid-cols-2 gap-2.5">
            <figure v-for="slot in ['a', 'b'] as const" :key="slot" class="flex flex-col gap-1">
              <div class="checker-small grid h-30 place-items-center overflow-hidden rounded-lg border border-border">
                <canvas :ref="(element) => setPreview(slot, element)" class="block max-h-[118px] max-w-full" />
              </div>
              <figcaption class="flex justify-between gap-1.5 text-xs text-muted">
                <span>{{ slot.toUpperCase() }}</span>
                <span class="tabular-nums">{{ exportSize(slot) }}</span>
              </figcaption>
            </figure>
          </div>
          <div class="my-1.5 grid grid-cols-2 gap-2">
            <label class="flex flex-col gap-1 text-xs text-muted">
              形式
              <select
                v-model="format"
                class="min-h-10 rounded-lg border border-border bg-sunken px-2.5 text-[1rem] text-fg focus-visible:outline-2 focus-visible:outline-primary"
              >
                <option value="png">PNG</option>
                <option value="jpeg">JPEG</option>
                <option value="webp">WebP</option>
              </select>
            </label>
            <NumberField v-if="format !== 'png'" v-model="quality" label="画質（%）" :min="10" :max="100" />
          </div>
          <label class="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
            <input v-model="native" type="checkbox" class="size-4.5 accent-primary" />
            B を元の解像度で書き出す
          </label>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              :class="[button, 'border-primary bg-primary font-bold text-(--color-base) hover:border-fg']"
              :disabled="!ready"
              @click="saveBoth"
            >
              両方保存
            </button>
            <button type="button" :class="button" :disabled="!layers.a" @click="save('a')">A だけ</button>
            <button type="button" :class="button" :disabled="!ready" @click="save('b')">B だけ</button>
          </div>
          <p class="mt-1.5 min-h-[1.4em] text-xs text-fg" role="status" aria-live="polite">{{ message }}</p>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.checker {
  background: repeating-conic-gradient(var(--color-raised) 0 25%, var(--color-surface) 0 50%) 0 0 / 20px 20px;
}

.checker-small {
  background: repeating-conic-gradient(var(--color-raised) 0 25%, var(--color-surface) 0 50%) 0 0 / 12px 12px;
}
</style>
