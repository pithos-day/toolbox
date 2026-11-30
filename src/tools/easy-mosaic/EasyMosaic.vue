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
import { useCanvasZoom } from '../../composables/useCanvasZoom';
import {
  clamp,
  type Handle,
  handlePoints,
  hitTest,
  moveRect,
  type Point,
  type Rect,
  rectFromCorners,
  resizeRect,
  type Size,
} from '../stack-crop/geometry';
import {
  canvasToBlob,
  downloadBlob,
  type ExportFormat,
  type Layer,
  loadImageFile,
  outputFileName,
} from '../stack-crop/render';
import { sampleLayers } from '../stack-crop/sample';
import { MIN_STRENGTH } from './effects';
import { History } from './history';
import {
  type Effect,
  type EffectKind,
  exportCanvas,
  type Region,
  renderMosaic,
  traceShape,
} from './render';
import { insideShape, type Shape, squareCorner } from './shape';

const KINDS: { value: EffectKind; label: string; strengthLabel: string }[] = [
  { value: 'pixelate', label: 'モザイク', strengthLabel: 'マスの大きさ' },
  { value: 'blur', label: 'ぼかし', strengthLabel: 'ぼかしの半径' },
  { value: 'fill', label: '塗りつぶし', strengthLabel: '' },
];
const SHAPES: { value: Shape; label: string }[] = [
  { value: 'rect', label: '四角' },
  { value: 'ellipse', label: '円' },
];
const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: 'png', label: 'PNG' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'webp', label: 'WebP' },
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
/** 何もないところでこれだけ（画面の px）動かしたら、新しい範囲を作り始める。 */
const NEW_REGION_THRESHOLD = 4;
const PREVIEW_WIDTH = 280;
const PREVIEW_HEIGHT = 120;

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const buttonBase = `inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-sm disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`;
const button = `${buttonBase} border-border bg-raised text-fg hover:border-muted disabled:hover:border-border`;
const primaryButton = `${buttonBase} border-primary bg-primary font-bold text-(--color-base) hover:brightness-110 disabled:hover:brightness-100`;
const iconButton = `inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-raised hover:text-fg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent ${focusRing}`;
const segment = `inline-flex min-h-8 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm ${focusRing}`;
const segmentOn = 'bg-raised font-bold text-fg shadow-[inset_0_0_0_1px_var(--color-border)]';
const segmentOff = 'text-muted hover:text-fg';
const sectionHeading = 'text-xs font-bold tracking-wider text-muted';

// --- 状態 ---

const layer = shallowRef<Layer>();
const usingSample = ref(false);
/** 範囲の一覧。後ろほど上に重なる。 */
const regions = ref<Region[]>([]);
const selectedId = ref<number>();
/** 新しい範囲に使う効果。最後に選んだ設定を引き継ぐ。 */
const defaults = reactive<Effect>({
  kind: 'pixelate',
  strength: 12,
  color: '#000000',
  shape: 'rect',
});
const showFrames = ref(true);
const format = ref<ExportFormat>('png');
const quality = ref(92);
const message = ref('');
const messageIsError = ref(false);

const stage = useTemplateRef('stage');
const canvas = useTemplateRef('canvas');
const preview = useTemplateRef('preview');
const cursor = ref('default');
const draggingOver = ref<'slot' | 'stage'>();
/** 範囲をかけた結果。表示と書き出しで同じものを使う。 */
const result = document.createElement('canvas');
let nextId = 1;

const size = computed(() => layer.value?.size);
const selected = computed(() => regions.value.find((region) => region.id === selectedId.value));
/** パネルで調整する効果。範囲を選んでいればその範囲、なければ新しい範囲の設定。 */
const effect = computed<Effect>(() => selected.value ?? defaults);
const strengthLabel = computed(
  () => KINDS.find((item) => item.value === effect.value.kind)?.strengthLabel ?? '',
);
const strengthMax = computed(() => {
  const s = size.value;
  return s ? Math.max(64, Math.round(Math.min(s.width, s.height) / 4)) : 64;
});
/** 一覧は上に重なっている順（描く順の逆）に並べる。 */
const listed = computed(() => [...regions.value].reverse());

const {
  choice: zoomChoice,
  zoom,
  options: zoomOptions,
  onWheel,
} = useCanvasZoom(size, stage, canvas, 4);

const canvasStyle = computed(() => {
  const s = size.value;
  if (!s) return { width: '0', height: '0' };
  return {
    width: `${s.width * zoom.value}px`,
    height: `${s.height * zoom.value}px`,
    imageRendering: zoom.value >= 2 ? ('pixelated' as const) : ('auto' as const),
    cursor: cursor.value,
  };
});

function say(text: string, isError = false): void {
  message.value = text;
  messageIsError.value = isError;
}

function kindLabel(kind: EffectKind): string {
  return KINDS.find((item) => item.value === kind)?.label ?? kind;
}

function regionSummary(region: Region): string {
  const detail = region.kind === 'fill' ? '' : ` ${region.strength}px`;
  return `${kindLabel(region.kind)}${detail}`;
}

/** 画像の短い辺から、ほどよく隠れる強度を決める。 */
function defaultStrength({ width, height }: Size): number {
  return clamp(Math.round(Math.min(width, height) / 40), 8, 200);
}

// --- 画像の読み込み ---

function setLayer(next: Layer, sample = false): void {
  layer.value = next;
  usingSample.value = sample;
  regions.value = [];
  selectedId.value = undefined;
  nextId = 1;
  defaults.strength = defaultStrength(next.size);
  resetHistory();
  say('');
}

async function load(files: File[]): Promise<void> {
  const file = files.find((entry) => entry.type.startsWith('image/'));
  if (!file) {
    say('画像ファイルを選んでください', true);
    return;
  }
  try {
    setLayer(await loadImageFile(file));
  } catch (error) {
    say(error instanceof Error ? error.message : String(error), true);
  }
}

function onFileInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  void load([...(input.files ?? [])]);
  input.value = '';
}

function onDrop(event: DragEvent): void {
  draggingOver.value = undefined;
  void load([...(event.dataTransfer?.files ?? [])]);
}

function onPaste(event: ClipboardEvent): void {
  const item = [...(event.clipboardData?.items ?? [])].find((entry) =>
    entry.type.startsWith('image/'),
  );
  const file = item?.getAsFile();
  if (file) void load([file]);
}

// --- 元に戻す ---

/**
 * 変更が止まってから履歴に記録するまでの待ち時間（ms）。
 * スライダーや数値の入力、矢印キーの連打は、手を止めた所で 1 回の操作として数える。
 */
const COMMIT_DELAY = 400;
const history = new History('[]');
/** History は reactive ではないので、変わったことをこれで知らせる。 */
const historyVersion = ref(0);
const canUndo = computed(() => historyVersion.value >= 0 && history.canUndo);
const canRedo = computed(() => historyVersion.value >= 0 && history.canRedo);
let commitTimer = 0;

function snapshot(): string {
  return JSON.stringify(regions.value);
}

function commitNow(): void {
  clearTimeout(commitTimer);
  commitTimer = 0;
  if (history.commit(snapshot())) historyVersion.value++;
}

function scheduleCommit(): void {
  clearTimeout(commitTimer);
  // ドラッグ中は離した時にまとめて記録する
  commitTimer = window.setTimeout(() => {
    if (!drag) commitNow();
  }, COMMIT_DELAY);
}

function resetHistory(): void {
  clearTimeout(commitTimer);
  commitTimer = 0;
  history.reset(snapshot());
  historyVersion.value++;
}

function restore(state: string | undefined): void {
  if (state === undefined) return;
  regions.value = JSON.parse(state) as Region[];
  if (!selected.value) selectedId.value = undefined;
  historyVersion.value++;
}

function undo(): void {
  if (drag) return;
  commitNow();
  restore(history.undo());
}

function redo(): void {
  if (drag) return;
  commitNow();
  restore(history.redo());
}

// 戻した直後も呼ばれるが、記録済みの状態と同じなので履歴は増えない
watch(regions, scheduleCommit, { deep: true });

// --- 範囲の操作 ---

function addRegion(rect: Rect): Region {
  const region: Region = { id: nextId++, rect, ...defaults };
  regions.value.push(region);
  selectedId.value = region.id;
  // push した後の reactive な方を返す
  return regions.value[regions.value.length - 1] ?? region;
}

function removeRegion(id: number): void {
  regions.value = regions.value.filter((region) => region.id !== id);
  if (selectedId.value === id) selectedId.value = undefined;
}

function clearRegions(): void {
  regions.value = [];
  selectedId.value = undefined;
}

/** 範囲を重なりの上（+1）か下（-1）へ動かす。 */
function restack(id: number, direction: 1 | -1): void {
  const list = regions.value;
  const index = list.findIndex((region) => region.id === id);
  const other = index + direction;
  const a = list[index];
  const b = list[other];
  if (!a || !b) return;
  list[index] = b;
  list[other] = a;
}

function select(id: number | undefined): void {
  selectedId.value = id;
  const region = selected.value;
  // 選んだ範囲の設定を、次に作る範囲にも引き継ぐ
  if (region) {
    const { kind, strength, color, shape } = region;
    Object.assign(defaults, { kind, strength, color, shape });
  }
}

function setEffect(patch: Partial<Effect>): void {
  Object.assign(defaults, patch);
  if (selected.value) Object.assign(selected.value, patch);
}

function setStrength(value: number): void {
  if (Number.isFinite(value))
    setEffect({ strength: clamp(Math.round(value), MIN_STRENGTH, strengthMax.value) });
}

function setRectField(field: keyof Rect, value: number): void {
  const region = selected.value;
  const s = size.value;
  if (!region || !s) return;
  const next = { ...region.rect, [field]: value };
  region.rect = rectFromCorners(next.x, next.y, next.x + next.w, next.y + next.h, s);
}

// --- 描画 ---

let frame = 0;
let resultDirty = true;
let colors = { selected: '#1fb0ff', frame: '#ffffff' };

function requestDraw(): void {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    draw();
  });
}

function updateResult(): void {
  if (!resultDirty || !layer.value) return;
  renderMosaic(layer.value, regions.value, result);
  resultDirty = false;
}

function draw(): void {
  updateResult();
  drawPreview();
  const ctx = canvas.value?.getContext('2d');
  const s = size.value;
  if (!ctx || !s) return;
  const px = 1 / zoom.value;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, s.width, s.height);
  ctx.drawImage(result, 0, 0);

  ctx.save();
  if (showFrames.value) {
    ctx.font = `bold ${11 * px}px sans-serif`;
    ctx.textBaseline = 'middle';
    for (const region of regions.value) {
      const { x, y } = region.rect;
      traceShape(ctx, region.shape, region.rect);
      ctx.setLineDash([]);
      ctx.lineWidth = 3 * px;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.stroke();
      ctx.setLineDash([5 * px, 4 * px]);
      ctx.lineWidth = px;
      ctx.strokeStyle = colors.frame;
      ctx.stroke();
      // 一覧と見比べられるよう、左上に番号を付ける
      const label = String(region.id);
      const tagW = ctx.measureText(label).width + 8 * px;
      const tagH = 15 * px;
      ctx.fillStyle = region.id === selectedId.value ? colors.selected : 'rgba(16, 20, 24, 0.8)';
      ctx.fillRect(x, y, tagW, tagH);
      ctx.fillStyle = region.id === selectedId.value ? '#101418' : '#ffffff';
      ctx.fillText(label, x + 4 * px, y + tagH / 2);
    }
  }

  const region = selected.value;
  if (region) {
    const { x, y, w, h } = region.rect;
    if (region.shape !== 'rect') {
      // ハンドルの位置が分かるよう、外接する四角を薄く描く
      ctx.setLineDash([3 * px, 3 * px]);
      ctx.lineWidth = px;
      ctx.strokeStyle = colors.selected;
      ctx.globalAlpha = 0.6;
      ctx.strokeRect(x, y, w, h);
      ctx.globalAlpha = 1;
    }
    traceShape(ctx, region.shape, region.rect);
    ctx.setLineDash([]);
    ctx.lineWidth = 3.5 * px;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.stroke();
    ctx.lineWidth = 1.5 * px;
    ctx.strokeStyle = colors.selected;
    ctx.stroke();
    const handle = 9 * px;
    for (const point of Object.values(handlePoints(region.rect))) {
      ctx.fillStyle = '#101418';
      ctx.fillRect(
        point.x - handle / 2 - px,
        point.y - handle / 2 - px,
        handle + 2 * px,
        handle + 2 * px,
      );
      ctx.fillStyle = colors.selected;
      ctx.fillRect(point.x - handle / 2, point.y - handle / 2, handle, handle);
    }
  }
  ctx.restore();
}

function drawPreview(): void {
  const target = preview.value;
  const s = size.value;
  if (!target || !s) return;
  const factor = Math.min(1, PREVIEW_WIDTH / s.width, PREVIEW_HEIGHT / s.height);
  target.width = Math.max(1, Math.round(s.width * factor));
  target.height = Math.max(1, Math.round(s.height * factor));
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(result, 0, 0, target.width, target.height);
}

watch(
  [layer, regions],
  () => {
    resultDirty = true;
  },
  { deep: true, flush: 'sync' },
);

watch(
  () => [layer.value, regions.value, selectedId.value, showFrames.value, zoom.value],
  async () => {
    // canvas の大きさが変わると中身が消えるので、DOM の更新を待ってから描く
    await nextTick();
    requestDraw();
  },
  { deep: true },
);

// --- キャンバスの操作 ---

type Drag =
  | { kind: 'move'; region: Region; start: Point; rect: Rect }
  | { kind: 'resize'; region: Region; start: Point; rect: Rect; handle: Handle }
  | { kind: 'new'; start: Point; region?: Region };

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

/**
 * p の上にある範囲。選んでいる範囲のハンドルと内側（楕円でも外接する四角）を、重なりより優先する。
 * 選んでいない範囲は形の内側だけで当たりを取る。
 */
function pick(p: Point): { region: Region; hit: Handle | 'inside' } | undefined {
  const current = selected.value;
  if (current) {
    const hit = hitTest(current.rect, p, 10 / zoom.value);
    if (hit) return { region: current, hit };
  }
  for (const region of listed.value) {
    if (insideShape(region.shape, region.rect, p)) return { region, hit: 'inside' };
  }
  return undefined;
}

function onPointerDown(event: PointerEvent): void {
  if (!size.value || !canvas.value || event.button !== 0) return;
  canvas.value.focus();
  // ドラッグの前までの変更を、ドラッグとは別の操作として記録しておく
  commitNow();
  const start = toImage(event);
  const target = pick(start);
  if (!target) {
    select(undefined);
    drag = { kind: 'new', start };
  } else {
    select(target.region.id);
    const rect = { ...target.region.rect };
    drag =
      target.hit === 'inside'
        ? { kind: 'move', region: target.region, start, rect }
        : { kind: 'resize', region: target.region, start, rect, handle: target.hit };
  }
  canvas.value.setPointerCapture(event.pointerId);
}

function onPointerMove(event: PointerEvent): void {
  const s = size.value;
  if (!s) return;
  const p = toImage(event);
  if (!drag) {
    const target = pick(p);
    cursor.value = target ? CURSORS[target.hit] : 'crosshair';
    return;
  }
  const dx = p.x - drag.start.x;
  const dy = p.y - drag.start.y;
  switch (drag.kind) {
    case 'move':
      drag.region.rect = moveRect(drag.rect, dx, dy, s);
      break;
    case 'resize':
      drag.region.rect = resizeRect(drag.rect, drag.handle, dx, dy, s);
      break;
    case 'new': {
      // Shift を押している間は正方形（円）にそろえる
      const corner = event.shiftKey ? squareCorner(drag.start, p) : p;
      const rect = rectFromCorners(drag.start.x, drag.start.y, corner.x, corner.y, s);
      if (drag.region) drag.region.rect = rect;
      else if (Math.hypot(dx, dy) * zoom.value >= NEW_REGION_THRESHOLD) {
        drag.region = addRegion(rect);
        usingSample.value = false;
      }
      break;
    }
  }
}

function endDrag(): void {
  if (!drag) return;
  drag = undefined;
  commitNow();
}

function onKeyDown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest('input, select, textarea') || !size.value) return;
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    const key = event.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (key === 'z' && !event.shiftKey) undo();
      else redo();
    }
    return;
  }
  const region = selected.value;
  if (event.key === 'Escape') {
    select(undefined);
    return;
  }
  if (!region) return;
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    removeRegion(region.id);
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
  region.rect = moveRect(region.rect, direction[0] * step, direction[1] * step, size.value);
}

// --- 書き出し ---

async function save(): Promise<void> {
  const source = layer.value;
  if (!source) return;
  updateResult();
  const blob = await canvasToBlob(
    exportCanvas(result, format.value),
    format.value,
    clamp(quality.value, 10, 100) / 100,
  );
  if (!blob) {
    say('画像を作れませんでした', true);
    return;
  }
  const name = outputFileName(source.name, blob, 'mosaic');
  downloadBlob(blob, name);
  say(`${name} を保存しました`);
}

// --- 起動と後片付け ---

onMounted(() => {
  const style = getComputedStyle(document.documentElement);
  colors = {
    ...colors,
    selected: style.getPropertyValue('--color-primary').trim() || colors.selected,
  };
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('paste', onPaste);

  // 起動時は見本の画像で、使っている途中の状態にする
  setLayer(sampleLayers().a, true);
  addRegion({ x: 360, y: 380, w: 200, h: 140 });
  defaults.kind = 'blur';
  addRegion({ x: 690, y: 70, w: 140, h: 140 });
  defaults.kind = 'pixelate';
  selectedId.value = undefined;
  resetHistory();
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeyDown);
  document.removeEventListener('paste', onPaste);
  cancelAnimationFrame(frame);
  clearTimeout(commitTimer);
});
</script>

<template>
  <div class="mx-auto flex max-w-[1600px] flex-col px-4 pb-4 sm:px-6 min-[900px]:h-[calc(100dvh-2.5rem)] min-[900px]:min-h-[36rem]">
    <header class="flex flex-wrap items-baseline gap-x-4 gap-y-1 pt-4 pb-3">
      <h1 class="font-mincho text-3xl text-fg">かんたんモザイク</h1>
      <p class="text-sm text-muted">隠したい所をドラッグで囲んで、モザイクやぼかしをかけます。画像はブラウザの外に出ません。</p>
    </header>

    <div class="grid items-start gap-4 min-[900px]:min-h-0 min-[900px]:flex-1 min-[900px]:grid-cols-[minmax(0,1fr)_320px] min-[900px]:grid-rows-[minmax(0,1fr)]">
      <section class="flex min-w-0 flex-col gap-2 min-[900px]:h-full">
        <!-- ツールバー：見え方 -->
        <div class="flex flex-wrap items-center gap-2">
          <p class="flex min-h-9 items-center gap-2 text-sm text-muted">
            <svg class="size-4 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <rect x="2.75" y="2.75" width="10.5" height="10.5" rx="1" stroke-dasharray="2 1.5" />
              <path d="M8 5.5v5M5.5 8h5" stroke-linecap="round" />
            </svg>
            何もない所をドラッグで新しい範囲、範囲をドラッグで移動
          </p>

          <div class="ml-auto flex items-center gap-2">
            <div class="flex items-center">
              <button type="button" :class="iconButton" title="元に戻す（Ctrl+Z）" aria-label="元に戻す" :disabled="!canUndo" @click="undo">
                <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5.5 3 2.5 6l3 3M2.5 6h7a4 4 0 0 1 0 8H7" />
                </svg>
              </button>
              <button type="button" :class="iconButton" title="やり直す（Ctrl+Shift+Z）" aria-label="やり直す" :disabled="!canRedo" @click="redo">
                <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="m10.5 3 3 3-3 3M13.5 6h-7a4 4 0 0 0 0 8H9" />
                </svg>
              </button>
            </div>
            <label class="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-sunken px-3 text-sm whitespace-nowrap">
              <input v-model="showFrames" type="checkbox" class="size-4 accent-primary" :disabled="!layer" />
              枠を表示
            </label>
            <label class="flex items-center gap-2 text-sm text-muted">
              <span class="sr-only">表示倍率</span>
              <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <circle cx="7" cy="7" r="4.75" />
                <path d="M10.5 10.5 14 14" stroke-linecap="round" />
              </svg>
              <select v-model="zoomChoice" :class="['min-h-9 rounded-lg border border-border bg-sunken px-2 text-sm text-fg', focusRing]">
                <option v-for="item in zoomOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
          </div>
        </div>

        <!-- キャンバス -->
        <div
          ref="stage"
          class="checker relative grid h-[clamp(16rem,50dvh,36rem)] place-items-center overflow-auto rounded-xl border border-border p-3 min-[900px]:h-auto min-[900px]:min-h-0 min-[900px]:flex-1"
          :class="{ 'outline-2 -outline-offset-8 outline-dashed outline-primary': draggingOver === 'stage' }"
          @dragover.prevent="draggingOver = 'stage'"
          @wheel="onWheel"
          @dragleave="draggingOver = undefined"
          @drop.prevent="onDrop"
        >
          <canvas
            v-show="layer"
            ref="canvas"
            class="block touch-none shadow-[0_8px_30px_rgba(0,0,0,0.35)] focus-visible:outline-2 focus-visible:outline-primary"
            tabindex="0"
            aria-label="モザイクをかける範囲を作るキャンバス"
            :width="size?.width ?? 0"
            :height="size?.height ?? 0"
            :style="canvasStyle"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="endDrag"
            @pointercancel="endDrag"
          />
          <div v-if="!layer" class="flex max-w-sm flex-col items-center gap-3 rounded-xl bg-surface/90 px-6 py-8 text-center">
            <p class="text-sm text-fg">画像をここにドロップ、または貼り付け</p>
            <label :class="[button, 'px-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary']">
              <input type="file" accept="image/*" class="sr-only" @change="onFileInput" />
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
            <kbd class="ml-1 rounded border border-border px-1 font-sans">Delete</kbd> 削除
            <kbd class="ml-1 rounded border border-border px-1 font-sans">Shift</kbd>+ドラッグ 正方形・正円
            <kbd class="ml-1 rounded border border-border px-1 font-sans">Ctrl+Z</kbd> 元に戻す
            <kbd class="ml-1 rounded border border-border px-1 font-sans">Ctrl+ホイール</kbd> 拡大縮小
          </p>
        </div>
      </section>

      <!-- サイドバー -->
      <aside class="flex flex-col overflow-hidden rounded-xl border border-border bg-surface min-[900px]:max-h-full">
        <div class="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
          <section class="p-4" aria-labelledby="easy-mosaic-image">
            <h2 id="easy-mosaic-image" :class="[sectionHeading, 'mb-2']">画像</h2>
            <label
              class="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border bg-sunken px-2.5 py-2 hover:border-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary"
              :class="draggingOver === 'slot' ? 'border-primary border-dashed' : 'border-border'"
              @dragover.prevent.stop="draggingOver = 'slot'"
              @dragleave="draggingOver = undefined"
              @drop.prevent.stop="onDrop"
            >
              <input type="file" accept="image/*" class="sr-only" @change="onFileInput" />
              <svg class="size-7 shrink-0 rounded-md bg-fg/10 p-1.5 text-fg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
                <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1" />
                <path d="m1.75 11 3.5-3.5 3 3 2-2 4 4" />
              </svg>
              <span class="flex min-w-0 flex-1 flex-col">
                <span v-if="layer" class="truncate text-sm text-fg" :title="layer.name">{{ layer.name }}</span>
                <span v-else class="text-sm text-subtle">クリックまたはドロップ</span>
              </span>
              <span v-if="layer" class="shrink-0 text-xs text-subtle tabular-nums">{{ layer.size.width }}×{{ layer.size.height }}</span>
            </label>
          </section>

          <section class="p-4" aria-labelledby="easy-mosaic-regions">
            <div class="mb-2 flex items-center justify-between">
              <h2 id="easy-mosaic-regions" :class="sectionHeading">
                範囲 <span class="font-normal tabular-nums">{{ regions.length }}</span>
              </h2>
              <button
                type="button"
                :class="iconButton"
                title="範囲をすべて削除"
                aria-label="範囲をすべて削除"
                :disabled="regions.length === 0"
                @click="clearRegions"
              >
                <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.75 9h6.5l.75-9M6.75 7v4M9.25 7v4" />
                </svg>
              </button>
            </div>
            <p v-if="regions.length === 0" class="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted">
              画像の上をドラッグして、隠す範囲を作ります
            </p>
            <ul v-else class="flex flex-col gap-1" aria-label="範囲の一覧（上にあるものほど手前）">
              <li
                v-for="(region, index) in listed"
                :key="region.id"
                class="flex items-center gap-1 rounded-lg border pr-1"
                :class="region.id === selectedId ? 'border-primary bg-primary/10' : 'border-border bg-sunken hover:border-muted'"
              >
                <button
                  type="button"
                  :class="['flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-left', focusRing]"
                  :aria-pressed="region.id === selectedId"
                  @click="select(region.id === selectedId ? undefined : region.id)"
                >
                  <span
                    class="grid h-5 min-w-5 shrink-0 place-items-center rounded px-1 text-xs font-bold tabular-nums"
                    :class="region.id === selectedId ? 'bg-primary text-(--color-base)' : 'bg-fg/10 text-fg'"
                  >
                    {{ region.id }}
                  </span>
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span class="flex items-center gap-1.5 text-sm text-fg">
                      <svg class="size-3.5 shrink-0 text-muted" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" :aria-label="region.shape === 'ellipse' ? '円' : '四角'" role="img">
                        <ellipse v-if="region.shape === 'ellipse'" cx="7" cy="7" rx="5.5" ry="5.5" />
                        <rect v-else x="1.75" y="1.75" width="10.5" height="10.5" rx="1" />
                      </svg>
                      <span
                        v-if="region.kind === 'fill'"
                        class="size-3 shrink-0 rounded-sm border border-border"
                        :style="{ backgroundColor: region.color }"
                        aria-hidden="true"
                      />
                      {{ regionSummary(region) }}
                    </span>
                    <span class="text-xs text-subtle tabular-nums">{{ region.rect.w }}×{{ region.rect.h }}</span>
                  </span>
                </button>
                <button
                  type="button"
                  :class="iconButton"
                  title="手前へ"
                  aria-label="手前へ"
                  :disabled="index === 0"
                  @click="restack(region.id, 1)"
                >
                  <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m4 10 4-4 4 4" />
                  </svg>
                </button>
                <button
                  type="button"
                  :class="iconButton"
                  title="奥へ"
                  aria-label="奥へ"
                  :disabled="index === listed.length - 1"
                  @click="restack(region.id, -1)"
                >
                  <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m4 6 4 4 4-4" />
                  </svg>
                </button>
                <button
                  type="button"
                  :class="[iconButton, 'hover:text-danger']"
                  :title="`範囲 ${region.id} を削除`"
                  :aria-label="`範囲 ${region.id} を削除`"
                  @click="removeRegion(region.id)"
                >
                  <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                    <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
                  </svg>
                </button>
              </li>
            </ul>
          </section>

          <section class="p-4" aria-labelledby="easy-mosaic-effect">
            <div class="mb-2 flex items-baseline justify-between">
              <h2 id="easy-mosaic-effect" :class="sectionHeading">効果</h2>
              <span class="text-xs text-subtle">{{ selected ? `範囲 ${selected.id}` : '新しく作る範囲' }}</span>
            </div>
            <div class="flex rounded-lg border border-border bg-sunken p-0.5" role="group" aria-label="効果の種類">
              <button
                v-for="item in KINDS"
                :key="item.value"
                type="button"
                :class="[segment, 'flex-1 px-2', effect.kind === item.value ? segmentOn : segmentOff]"
                :aria-pressed="effect.kind === item.value"
                :disabled="!layer"
                @click="setEffect({ kind: item.value })"
              >
                {{ item.label }}
              </button>
            </div>
            <div class="mt-2 flex rounded-lg border border-border bg-sunken p-0.5" role="group" aria-label="範囲の形">
              <button
                v-for="item in SHAPES"
                :key="item.value"
                type="button"
                :class="[segment, 'flex-1 px-2', effect.shape === item.value ? segmentOn : segmentOff]"
                :aria-pressed="effect.shape === item.value"
                :disabled="!layer"
                @click="setEffect({ shape: item.value })"
              >
                <svg class="size-3.5 shrink-0" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                  <ellipse v-if="item.value === 'ellipse'" cx="7" cy="7" rx="5.5" ry="5.5" />
                  <rect v-else x="1.75" y="1.75" width="10.5" height="10.5" rx="1" />
                </svg>
                {{ item.label }}
              </button>
            </div>
            <div v-if="effect.kind !== 'fill'" class="mt-2 flex flex-col gap-1.5">
              <NumberField
                :label="strengthLabel"
                unit="px"
                :model-value="effect.strength"
                :min="MIN_STRENGTH"
                :max="strengthMax"
                :disabled="!layer"
                @update:model-value="setStrength"
              />
              <input
                type="range"
                class="w-full accent-primary disabled:cursor-not-allowed"
                :aria-label="strengthLabel"
                :min="MIN_STRENGTH"
                :max="strengthMax"
                :value="effect.strength"
                :disabled="!layer"
                @input="setStrength(Number(($event.target as HTMLInputElement).value))"
              />
            </div>
            <label v-else class="mt-2 flex min-h-9 items-center gap-2 rounded-lg border border-border bg-sunken pr-1 pl-2.5 text-xs text-muted">
              <span class="flex-1">色</span>
              <span class="text-sm text-fg tabular-nums uppercase">{{ effect.color }}</span>
              <input
                type="color"
                class="h-7 w-10 cursor-pointer rounded border-0 bg-transparent"
                :value="effect.color"
                :disabled="!layer"
                @input="setEffect({ color: ($event.target as HTMLInputElement).value })"
              />
            </label>

            <template v-if="selected">
              <div class="mt-3 mb-2 flex items-baseline justify-between">
                <h3 :class="sectionHeading">位置と大きさ</h3>
                <span class="text-xs text-subtle">画像の座標</span>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                <NumberField label="X" unit="px" :model-value="selected.rect.x" :min="0" @update:model-value="setRectField('x', $event)" />
                <NumberField label="Y" unit="px" :model-value="selected.rect.y" :min="0" @update:model-value="setRectField('y', $event)" />
                <NumberField label="幅" unit="px" :model-value="selected.rect.w" :min="1" @update:model-value="setRectField('w', $event)" />
                <NumberField label="高さ" unit="px" :model-value="selected.rect.h" :min="1" @update:model-value="setRectField('h', $event)" />
              </div>
            </template>
          </section>
        </div>

        <!-- 書き出し：いつでも押せるよう下に固定する -->
        <section class="border-t border-border bg-raised/40 p-4" aria-labelledby="easy-mosaic-export">
          <h2 id="easy-mosaic-export" :class="[sectionHeading, 'mb-2']">書き出し</h2>
          <figure class="flex flex-col gap-1">
            <div class="checker-small grid h-[124px] place-items-center overflow-hidden rounded-lg border border-border">
              <canvas v-show="layer" ref="preview" class="block max-h-[120px] max-w-full" />
            </div>
            <figcaption class="flex justify-between gap-1.5 text-xs">
              <span class="text-muted">仕上がり（枠は入りません）</span>
              <span class="text-muted tabular-nums">{{ size ? `${size.width}×${size.height}` : '—' }}</span>
            </figcaption>
          </figure>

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

          <button type="button" :class="[primaryButton, 'mt-3 w-full px-3']" :disabled="!layer" @click="save">
            <svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11" />
            </svg>
            保存
          </button>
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
