import { computed, nextTick, onBeforeUnmount, onMounted, type Ref, ref } from 'vue';
import { clamp, type Size } from '../tools/stack-crop/geometry.ts';

interface ElementRef<T extends HTMLElement> {
  readonly value: T | null;
}

type ZoomChoice = 'fit' | number;

const PRESETS = [0.5, 1, 2, 4, 8];
const MAX_ZOOM = 16;
/** ホイール 1 目盛り（deltaY = 100）でおよそ 14% 変わる。 */
const WHEEL_SPEED = 0.0015;

function percent(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}

/**
 * キャンバスの表示倍率。「全体」は stage に収まる倍率で、maxFit より大きくはしない。
 * Ctrl+ホイール（トラックパッドのピンチも含む）で、カーソルの下の点を動かさずに倍率を変える。
 */
export function useCanvasZoom(
  size: Ref<Size | undefined>,
  stage: ElementRef<HTMLElement>,
  canvas: ElementRef<HTMLCanvasElement>,
  maxFit: number,
) {
  const choice = ref<ZoomChoice>('fit');
  const stageSize = ref({ width: 0, height: 0 });

  const fit = computed(() => {
    const s = size.value;
    if (!s) return 1;
    const value = Math.min(
      (stageSize.value.width - 2) / s.width,
      (stageSize.value.height - 2) / s.height,
      maxFit,
    );
    return value > 0 ? value : 1;
  });
  const zoom = computed(() => (choice.value === 'fit' ? fit.value : choice.value));

  /** 選択肢。ホイールで決めた半端な倍率も、大きさの順に混ぜて出す。 */
  const options = computed(() => {
    const current = choice.value;
    const values =
      typeof current === 'number' && !PRESETS.includes(current) ? [...PRESETS, current] : PRESETS;
    return [
      { value: 'fit' as ZoomChoice, label: size.value ? `全体（${percent(fit.value)}）` : '全体' },
      ...[...values].sort((a, b) => a - b).map((value) => ({ value, label: percent(value) })),
    ];
  });

  function onWheel(event: WheelEvent): void {
    const target = canvas.value;
    const box = stage.value;
    if (!event.ctrlKey || !target || !box || !size.value) return;
    // ブラウザのページ全体の拡大を止める
    event.preventDefault();
    const lines = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.clientHeight : 1;
    const before = zoom.value;
    const after = clamp(
      before * Math.exp(-event.deltaY * lines * WHEEL_SPEED),
      Math.min(0.1, fit.value),
      MAX_ZOOM,
    );
    if (after === before) return;
    // カーソルの下にある画像の点を、拡大した後も同じ画面の位置に戻す
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / before;
    const y = (event.clientY - rect.top) / before;
    choice.value = after;
    void nextTick(() => {
      const moved = target.getBoundingClientRect();
      box.scrollLeft += moved.left + x * after - event.clientX;
      box.scrollTop += moved.top + y * after - event.clientY;
    });
  }

  let observer: ResizeObserver | undefined;
  onMounted(() => {
    if (!stage.value) return;
    observer = new ResizeObserver(([entry]) => {
      if (entry)
        stageSize.value = { width: entry.contentRect.width, height: entry.contentRect.height };
    });
    observer.observe(stage.value);
  });
  onBeforeUnmount(() => observer?.disconnect());

  return { choice, zoom, options, onWheel };
}
