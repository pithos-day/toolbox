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
  downloadBlob,
  drawPlaced,
  type ExportFormat,
  type Layer,
  loadImageFile,
  outputFileName,
  renderCrop,
} from './render';
import { sampleLayers } from './sample';

type Slot = 'a' | 'b';
type Mode = 'move' | 'crop' | 'both';

const MODES: { value: Mode; label: string; key: string; hint: string }[] = [
  { value: 'move', label: 'B を動かす', key: '1', hint: 'ドラッグで B の位置を合わせる' },
  { value: 'crop', label: '枠を動かす', key: '2', hint: 'ドラッグで切り抜く範囲を作る・動かす' },
  { value: 'both', label: '両方動かす', key: '3', hint: 'B と枠の位置関係を保ったまま動かす' },
];
const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: 'png', label: 'PNG' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'webp', label: 'WebP' },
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
const PREVIEW_HEIGHT = 94;

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const buttonBase = `inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-sm disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`;
const button = `${buttonBase} border-border bg-raised text-fg hover:border-muted disabled:hover:border-border`;
const toggledButton = `${buttonBase} border-primary bg-primary/15 text-primary`;
const primaryButton = `${buttonBase} border-primary bg-primary font-bold text-(--color-base) hover:brightness-110 disabled:hover:brightness-100`;
const iconButton = `inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-raised hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent ${focusRing}`;
const segment = `inline-flex min-h-8 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm ${focusRing}`;
const segmentOn = 'bg-raised font-bold text-fg shadow-[inset_0_0_0_1px_var(--color-border)]';
const segmentOff = 'text-muted hover:text-fg';
const sectionHeading = 'text-xs font-bold tracking-wider text-muted';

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
const messageIsError = ref(false);

const stage = useTemplateRef('stage');
const canvas = useTemplateRef('canvas');
const previews: Record<Slot, HTMLCanvasElement | undefined> = { a: undefined, b: undefined };
const stageSize = ref({ width: 0, height: 0 });
const cursor = ref('default');
const draggingOver = ref<Slot | 'stage'>();

const sizeA = computed(() => layers.a?.size);
const ready = computed(() => Boolean(layers.a && layers.b));

const zoom = computed(() => {
  const size = sizeA.value;
  if (!size) return 1;
  if (zoomChoice.value !== 'fit') return Number(zoomChoice.value);
  const fit = Math.min(
    (stageSize.value.width - 2) / size.width,
    (stageSize.value.height - 2) / size.height,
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

function say(text: string, isError = false): void {
  message.value = text;
  messageIsError.value = isError;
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
  say('');
}

async function loadInto(files: File[], slots: Slot[]): Promise<void> {
  const images = files.filter((file) => file.type.startsWith('image/'));
  if (images.length === 0) {
    say('画像ファイルを選んでください', true);
    return;
  }
  try {
    const loaded = await Promise.all(images.slice(0, slots.length).map(loadImageFile));
    loaded.forEach((layer, index) => {
      const slot = slots[index];
      if (slot) setLayer(slot, layer);
    });
  } catch (error) {
    say(error instanceof Error ? error.message : String(error), true);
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

/** 2 枚以上なら 1 枚目を A、2 枚目を B に、1 枚なら空いている方に入れる。 */
function loadMany(list: FileList | null | undefined): void {
  const files = [...(list ?? [])].filter((file) => file.type.startsWith('image/'));
  void loadInto(files, files.length >= 2 ? ['a', 'b'] : [nextSlot()]);
}

function onStageDrop(event: DragEvent): void {
  draggingOver.value = undefined;
  loadMany(event.dataTransfer?.files);
}

function onStageFileInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  loadMany(input.files);
  input.value = '';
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
    say('枠が画像全体なので動かせません。先に「枠を動かす」で範囲を小さくしてください', true);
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
  say('');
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
  else say('A と B が重なっていません', true);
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
    say('画像を作れませんでした。範囲を小さくして試してください', true);
    return;
  }
  const name = outputFileName(layer.name, blob, 'crop');
  downloadBlob(blob, name);
  say(`${name} を保存しました`);
}

async function saveBoth(): Promise<void> {
  await save('a');
  await save('b');
  if (!messageIsError.value) say('2 枚とも保存しました');
}

// --- 起動と後片付け ---

let observer: ResizeObserver | undefined;

onMounted(() => {
  const style = getComputedStyle(document.documentElement);
  colors = {
    frame: style.getPropertyValue('--color-warning').trim() || colors.frame,
    outline: style.getPropertyValue('--color-primary').trim() || colors.outline,
  };
  if (stage.value) {
    observer = new ResizeObserver(([entry]) => {
      if (entry)
        stageSize.value = { width: entry.contentRect.width, height: entry.contentRect.height };
    });
    observer.observe(stage.value);
  }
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
  document.removeEventListener('keydown', onKeyDown);
  document.removeEventListener('paste', onPaste);
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div class="mx-auto flex max-w-[1600px] flex-col px-4 pb-4 sm:px-6 min-[900px]:h-[calc(100dvh-2.5rem)] min-[900px]:min-h-[36rem]">
    <header class="flex flex-wrap items-baseline gap-x-4 gap-y-1 pt-4 pb-3">
      <h1 class="font-mincho text-3xl text-fg">重ねてクロップ</h1>
      <p class="text-sm text-muted">2 枚を重ねて位置を合わせ、同じ範囲で両方を切り抜きます。画像はブラウザの外に出ません。</p>
    </header>

    <div class="grid items-start gap-4 min-[900px]:min-h-0 min-[900px]:flex-1 min-[900px]:grid-cols-[minmax(0,1fr)_320px] min-[900px]:grid-rows-[minmax(0,1fr)]">
      <section class="flex min-w-0 flex-col gap-2 min-[900px]:h-full">
        <!-- ツールバー：操作の切り替えと見え方 -->
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex w-full rounded-lg border border-border bg-sunken p-0.5 sm:inline-flex sm:w-auto" role="group" aria-label="ドラッグで動かすもの">
            <button
              v-for="item in MODES"
              :key="item.value"
              type="button"
              :class="[segment, 'flex-1 px-2 sm:flex-none sm:px-3', mode === item.value ? segmentOn : segmentOff]"
              :aria-pressed="mode === item.value"
              :title="`${item.hint}（${item.key} キー）`"
              @click="setMode(item.value)"
            >
              <svg class="hidden size-4 shrink-0 min-[420px]:block" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <template v-if="item.value === 'move'">
                  <rect x="1.75" y="1.75" width="8.5" height="8.5" rx="1" stroke-dasharray="2 1.5" />
                  <rect x="5.75" y="5.75" width="8.5" height="8.5" rx="1" fill="currentColor" fill-opacity="0.25" />
                </template>
                <template v-else-if="item.value === 'crop'">
                  <path d="M4 1v11h11M1 4h11v11" stroke-linecap="round" />
                </template>
                <template v-else>
                  <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="1" stroke-dasharray="2 1.5" />
                  <rect x="4.75" y="4.75" width="6.5" height="6.5" fill="currentColor" fill-opacity="0.25" />
                </template>
              </svg>
              <span>{{ item.label }}</span>
              <kbd class="hidden rounded border border-border px-1 font-sans text-[0.6875rem] leading-4 font-normal text-subtle sm:inline">{{ item.key }}</kbd>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-x-3 rounded-lg border border-border bg-sunken px-3 py-1" :class="{ 'opacity-40': !layers.b }">
            <label class="flex min-h-8 items-center gap-2 text-sm text-muted" title="B の不透明度">
              <span>B</span>
              <input
                v-model.number="opacity"
                type="range"
                min="0"
                max="100"
                class="w-20 accent-primary disabled:cursor-not-allowed sm:w-24"
                aria-label="B の不透明度"
                :disabled="!layers.b || difference || hideB"
              />
              <output class="w-9 text-right text-fg tabular-nums">{{ opacity }}%</output>
            </label>
            <span class="h-5 w-px bg-border" aria-hidden="true" />
            <label class="flex min-h-8 cursor-pointer items-center gap-1.5 text-sm" title="一致している部分が黒くなる">
              <input v-model="difference" type="checkbox" class="size-4 accent-primary" :disabled="!layers.b" />
              差分
            </label>
            <label class="flex min-h-8 cursor-pointer items-center gap-1.5 text-sm whitespace-nowrap">
              <input v-model="hideB" type="checkbox" class="size-4 accent-primary" :disabled="!layers.b" />
              B を隠す
            </label>
          </div>

          <label class="ml-auto flex items-center gap-2 text-sm text-muted">
            <span class="sr-only">表示倍率</span>
            <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <circle cx="7" cy="7" r="4.75" />
              <path d="M10.5 10.5 14 14" stroke-linecap="round" />
            </svg>
            <select v-model="zoomChoice" :class="['min-h-9 rounded-lg border border-border bg-sunken px-2 text-sm text-fg', focusRing]">
              <option v-for="item in ZOOMS" :key="item.value" :value="item.value">
                {{ item.value === 'fit' && layers.a ? `全体（${Math.round(zoom * 100)}%）` : item.label }}
              </option>
            </select>
          </label>
        </div>

        <!-- キャンバス -->
        <div
          ref="stage"
          class="checker relative grid h-[clamp(16rem,50dvh,36rem)] place-items-center overflow-auto rounded-xl border border-border p-3 min-[900px]:h-auto min-[900px]:min-h-0 min-[900px]:flex-1"
          :class="{ 'outline-2 -outline-offset-8 outline-dashed outline-primary': draggingOver === 'stage' }"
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
          <div v-if="!layers.a" class="flex max-w-sm flex-col items-center gap-3 rounded-xl bg-surface/90 px-6 py-8 text-center">
            <svg class="size-10 text-subtle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <rect x="3" y="3" width="13" height="13" rx="1.5" />
              <rect x="8" y="8" width="13" height="13" rx="1.5" stroke-dasharray="3 2" />
            </svg>
            <p class="text-sm text-fg">画像をここにドロップ、または貼り付け</p>
            <p class="text-xs text-muted">2 枚まとめて入れると、1 枚目が A（基準）、2 枚目が B（重ねる方）になります</p>
            <label :class="[button, 'px-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary']">
              <input type="file" accept="image/*" multiple class="sr-only" @change="onStageFileInput" />
              画像を選ぶ
            </label>
          </div>
        </div>

        <!-- ステータス -->
        <div class="flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-0.5 text-xs">
          <p
            role="status"
            aria-live="polite"
            class="min-w-0"
            :class="message ? (messageIsError ? 'text-warning' : 'text-success') : 'text-muted'"
          >
            {{ message || (usingSample ? '見本の画像を表示中です。自分の画像を読み込むと置き換わります。' : '') }}
          </p>
          <p class="hidden items-center gap-1.5 text-subtle sm:flex">
            <kbd class="rounded border border-border px-1 font-sans">←↑↓→</kbd> 1px
            <kbd class="ml-1 rounded border border-border px-1 font-sans">Shift</kbd>+矢印 10px
          </p>
        </div>
      </section>

      <!-- サイドバー -->
      <aside
        class="flex flex-col overflow-hidden rounded-xl border border-border bg-surface min-[900px]:max-h-full"
      >
        <div class="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
          <section class="p-4" aria-labelledby="stack-crop-images">
            <div class="mb-2 flex items-center justify-between">
              <h2 id="stack-crop-images" :class="sectionHeading">画像</h2>
              <button
                type="button"
                :class="iconButton"
                title="A と B を入れ替え"
                aria-label="A と B を入れ替え"
                :disabled="!layers.a && !layers.b"
                @click="swap"
              >
                <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5 2v12M5 14l-2.5-2.5M5 14l2.5-2.5M11 14V2M11 2 8.5 4.5M11 2l2.5 2.5" />
                </svg>
              </button>
            </div>
            <div class="flex flex-col gap-1.5">
              <label
                v-for="slot in ['a', 'b'] as const"
                :key="slot"
                class="group flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border bg-sunken px-2.5 py-2 hover:border-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary"
                :class="draggingOver === slot ? 'border-primary border-dashed' : 'border-border'"
                @dragover.prevent.stop="draggingOver = slot"
                @dragleave="draggingOver = undefined"
                @drop.prevent.stop="onSlotDrop($event, slot)"
              >
                <input type="file" accept="image/*" class="sr-only" @change="onFileInput($event, slot)" />
                <span
                  class="grid size-7 shrink-0 place-items-center rounded-md text-sm font-bold"
                  :class="slot === 'a' ? 'bg-fg/10 text-fg' : 'bg-primary/15 text-primary'"
                  aria-hidden="true"
                >
                  {{ slot.toUpperCase() }}
                </span>
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="text-xs text-muted">{{ slot === 'a' ? '基準' : '重ねる' }}</span>
                  <span v-if="layers[slot]" class="truncate text-sm text-fg" :title="layers[slot]?.name">{{ layers[slot]?.name }}</span>
                  <span v-else class="text-sm text-subtle">クリックまたはドロップ</span>
                </span>
                <span v-if="layers[slot]" class="shrink-0 text-xs text-subtle tabular-nums">
                  {{ layers[slot]?.size.width }}×{{ layers[slot]?.size.height }}
                </span>
              </label>
            </div>
          </section>

          <section class="p-4" aria-labelledby="stack-crop-placement">
            <div class="mb-2 flex items-center justify-between">
              <h2 id="stack-crop-placement" :class="sectionHeading">B の位置</h2>
              <button
                type="button"
                :class="iconButton"
                title="B の位置を元に戻す"
                aria-label="B の位置を元に戻す"
                :disabled="!ready"
                @click="resetPlacement"
              >
                <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2v3.5H6" />
                </svg>
              </button>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <NumberField v-model="bLeft" label="X" unit="px" :digits="1" :disabled="!layers.b" />
              <NumberField v-model="bTop" label="Y" unit="px" :digits="1" :disabled="!layers.b" />
              <NumberField v-model="bScale" label="拡大" unit="%" :step="0.1" :min="1" :digits="1" :disabled="!layers.b" />
              <NumberField v-model="bRotation" label="回転" unit="°" :step="0.1" :digits="1" :disabled="!layers.b" />
            </div>
            <div class="mt-2 grid grid-cols-3 gap-1.5">
              <button
                type="button"
                :class="[placement.flip ? toggledButton : button, 'px-2']"
                :aria-pressed="placement.flip"
                :disabled="!layers.b"
                @click="placement.flip = !placement.flip"
              >
                左右反転
              </button>
              <button type="button" :class="[button, 'px-2']" :disabled="!ready" @click="centerB">中央へ</button>
              <button type="button" :class="[button, 'px-2']" :disabled="!ready" title="B の幅を A の幅に合わせる" @click="fitBToWidth">
                A の幅に
              </button>
            </div>
          </section>

          <section class="p-4" aria-labelledby="stack-crop-range">
            <div class="mb-2 flex items-baseline justify-between">
              <h2 id="stack-crop-range" :class="sectionHeading">切り抜く範囲</h2>
              <span class="text-xs text-subtle">A の座標</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <NumberField label="X" unit="px" :model-value="crop.x" :min="0" :disabled="!layers.a" @update:model-value="setCropField('x', $event)" />
              <NumberField label="Y" unit="px" :model-value="crop.y" :min="0" :disabled="!layers.a" @update:model-value="setCropField('y', $event)" />
              <NumberField label="幅" unit="px" :model-value="crop.w" :min="1" :disabled="!layers.a" @update:model-value="setCropField('w', $event)" />
              <NumberField label="高さ" unit="px" :model-value="crop.h" :min="1" :disabled="!layers.a" @update:model-value="setCropField('h', $event)" />
            </div>
            <div class="mt-2 grid grid-cols-2 gap-1.5">
              <button type="button" :class="[button, 'px-2']" :disabled="!layers.a" @click="cropAll">画像全体</button>
              <button type="button" :class="[button, 'px-2']" :disabled="!ready" @click="cropOverlap">重なる部分</button>
            </div>
          </section>
        </div>

        <!-- 書き出し：いつでも押せるよう下に固定する -->
        <section class="border-t border-border bg-raised/40 p-4" aria-labelledby="stack-crop-export">
          <h2 id="stack-crop-export" :class="[sectionHeading, 'mb-2']">書き出し</h2>
          <div class="grid grid-cols-2 gap-2">
            <figure v-for="slot in ['a', 'b'] as const" :key="slot" class="flex flex-col gap-1">
              <div class="checker-small grid h-24 place-items-center overflow-hidden rounded-lg border border-border">
                <canvas :ref="(element) => setPreview(slot, element)" class="block max-h-[94px] max-w-full" />
              </div>
              <figcaption class="flex justify-between gap-1.5 text-xs">
                <span :class="slot === 'a' ? 'text-fg' : 'text-primary'">{{ slot.toUpperCase() }}</span>
                <span class="text-muted tabular-nums">{{ exportSize(slot) }}</span>
              </figcaption>
            </figure>
          </div>

          <div class="mt-3 flex items-center gap-2">
            <div class="inline-flex rounded-lg border border-border bg-sunken p-0.5" role="group" aria-label="形式">
              <button
                v-for="item in FORMATS"
                :key="item.value"
                type="button"
                :class="[segment, 'px-2.5', format === item.value ? segmentOn : segmentOff]"
                :aria-pressed="format === item.value"
                @click="format = item.value"
              >
                {{ item.label }}
              </button>
            </div>
            <div v-if="format !== 'png'" class="min-w-0 flex-1">
              <NumberField v-model="quality" label="画質" unit="%" :min="10" :max="100" />
            </div>
          </div>
          <label class="mt-2 flex min-h-8 cursor-pointer items-center gap-2 text-sm" :class="{ 'opacity-40': !layers.b }">
            <input v-model="native" type="checkbox" class="size-4 accent-primary" :disabled="!layers.b" />
            B を元の解像度で書き出す
          </label>

          <div class="mt-3 flex gap-1.5">
            <button
              type="button"
              :class="[primaryButton, 'flex-1 px-3']"
              :disabled="!ready"
              @click="saveBoth"
            >
              <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11" />
              </svg>
              両方保存
            </button>
            <button type="button" :class="[button, 'px-3']" :disabled="!layers.a" @click="save('a')">A だけ</button>
            <button type="button" :class="[button, 'px-3']" :disabled="!ready" @click="save('b')">B だけ</button>
          </div>
        </section>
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
