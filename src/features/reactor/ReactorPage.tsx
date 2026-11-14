import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui';
import { EXPERIMENTS } from '../../data/experiments';
import { cx } from '../../lib/cx';
import { designToSimParams } from '../../store/design';
import { useLabStore } from '../../store/labStore';
import { ExperimentSwitch } from '../designer/ParamsSidebar';
import { ControlPanel } from './ControlPanel';
import { DebugLiquidPanel } from './DebugLiquidPanel';
import { Fallback2D } from './Fallback2D';
import { liquidOpacity, reactorSetup, type Speed } from './reactorSetup';
import { ReadingsPanel, type Readings } from './ReadingsPanel';
import { detectRenderSupport, type RenderSupport } from './renderSupport';
import { measureSafeArea } from './safeArea';
import type { CameraCommand, CameraView, SafeArea } from './scene/layout';
import { Timeline } from './Timeline';

const ReactorCanvas = lazy(() => import('./scene/ReactorCanvas'));

/** Phone layout (< 768 px): the scene, with one panel at a time over it. */
type MobileView = 'scene' | 'control' | 'readings';
const MOBILE_VIEWS: { id: MobileView; label: string }[] = [
  { id: 'scene', label: 'المشهد' },
  { id: 'control', label: 'التحكم' },
  { id: 'readings', label: 'القراءات' },
];

/** The solution before any reduction: clear (shown until the engine drives the colour). */
const CLEAR_SOLUTION = { hex: '#eef3f6', absorbance: 0 };

export function ReactorPage() {
  const experimentId = useLabStore((s) => s.experimentId);
  const setExperimentId = useLabStore((s) => s.setExperimentId);
  const design = useLabStore((s) => s.designs[experimentId]);
  const runParams = useLabStore((s) => s.runParams);
  // The run handed over by "ابدأ في المفاعل", else the current design of the experiment.
  const params = useMemo(
    () => (runParams?.experimentId === experimentId ? runParams : designToSimParams(design)),
    [runParams, experimentId, design],
  );
  const experiment = EXPERIMENTS[experimentId];
  const setup = useMemo(() => reactorSetup(params), [params]);

  const [support, setSupport] = useState<RenderSupport>(() => detectRenderSupport());
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [camera, setCamera] = useState<CameraCommand | null>(null);
  const [liquidHex, setLiquidHex] = useState(CLEAR_SOLUTION.hex);
  const [absorbance, setAbsorbance] = useState(CLEAR_SOLUTION.absorbance);
  const [view, setView] = useState<MobileView>('scene');

  // The stage area not covered by the panels or the timeline, kept current on resize and panel collapse.
  const stageRef = useRef<HTMLDivElement>(null);
  const [safe, setSafe] = useState<SafeArea | null>(null);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const next = measureSafeArea(stage, window.matchMedia('(min-width: 768px)').matches);
      // Whole-pixel comparison, so sub-pixel layout noise does not re-frame the camera.
      const key = (a: SafeArea | null) => JSON.stringify(a, (_, v: unknown) => (typeof v === 'number' ? Math.round(v) : v));
      setSafe((prev) => (key(prev) === key(next) ? prev : next));
    };
    const ro = new ResizeObserver(update);
    ro.observe(stage);
    stage.querySelectorAll('[data-reactor-panel], [data-reactor-timeline]').forEach((el) => ro.observe(el));
    update();
    return () => ro.disconnect();
  }, [view, support.mode]);

  const opacity = liquidOpacity(absorbance);
  const volumeL = setup.initialVolumeL;
  const goTo = (v: CameraView) => setCamera((c) => ({ view: v, nonce: (c?.nonce ?? 0) + 1 }));

  // Static readings at t = 0 until the run is wired to the engine.
  const readings: Readings = {
    t: 0,
    temperatureK: setup.temperatureK,
    X: 0,
    dMedian: null,
    sigmaG: null,
    statusAr: 'لم يبدأ التفاعل',
    hex: liquidHex,
  };

  const is3d = support.mode === '3d';
  return (
    <div data-metal={experiment.metal} className="flex min-h-0 flex-1 flex-col gap-3">
      <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="text-xl font-semibold md:text-title">المفاعل</h1>
        <ExperimentSwitch
          current={experimentId}
          onSelect={(id) => {
            setExperimentId(id);
            setRunning(false);
          }}
        />
        {is3d ? (
          <div className="ms-auto flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => goTo('overview')}>
              إعادة الكاميرا
            </Button>
            <Button size="sm" onClick={() => goTo('flask')}>
              اقترب من الدورق
            </Button>
          </div>
        ) : null}
      </header>

      <div ref={stageRef} className="relative min-h-0 flex-1 overflow-hidden rounded-panel border border-line bg-[#0b1220]">
        {is3d ? (
          <Suspense fallback={<p className="absolute inset-0 grid place-items-center text-sm text-ink-muted">جارٍ تحميل المشهد…</p>}>
            <ReactorCanvas
              setup={setup}
              volumeL={volumeL}
              liquidHex={liquidHex}
              liquidAbsorbance={absorbance}
              running={running}
              camera={camera}
              safe={safe}
              onContextLost={() =>
                setSupport({ mode: '2d', reasonAr: 'توقّف الرسم ثلاثي الأبعاد، فيُعرض المفاعل رسماً ثنائي الأبعاد.' })
              }
            />
          </Suspense>
        ) : (
          <Fallback2D setup={setup} volumeL={volumeL} liquidHex={liquidHex} liquidOpacity={opacity} reasonAr={support.reasonAr} />
        )}

        {/* Floating panels: HTML over the canvas; the gaps between them let the pointer reach the scene. */}
        <div className="pointer-events-none absolute inset-3 flex flex-col gap-3">
          {/* Phones: the open panel is a bottom sheet above the timeline. */}
          <div className="flex min-h-0 flex-1 items-start justify-between gap-3 max-md:items-end">
            <ControlPanel
              experiment={experiment}
              params={params}
              running={running}
              onToggleRun={() => setRunning((r) => !r)}
              onReset={() => setRunning(false)}
              speed={speed}
              onSpeed={setSpeed}
              className={cx('max-h-full w-full max-md:max-h-[60%] md:w-[290px] xl:w-[320px]', view === 'control' ? 'flex' : 'max-md:hidden')}
            />
            <ReadingsPanel
              r={readings}
              className={cx('max-h-full w-full max-md:max-h-[60%] md:w-[250px] xl:w-[280px]', view === 'readings' ? 'flex' : 'max-md:hidden')}
            />
          </div>
          <div className="flex shrink-0 items-end gap-3">
            <Timeline t={readings.t} durationS={setup.durationS} className="min-w-0 flex-1" />
            {import.meta.env.DEV ? (
              <DebugLiquidPanel hex={liquidHex} absorbance={absorbance} onHex={setLiquidHex} onAbsorbance={setAbsorbance} />
            ) : null}
          </div>
        </div>
      </div>

      {/* Phone: one panel at a time */}
      <nav aria-label="عرض الصفحة" className="shrink-0 pb-3 md:hidden">
        <div role="radiogroup" className="grid grid-cols-3 rounded-control bg-glass p-1">
          {MOBILE_VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={view === v.id}
              onClick={() => setView(v.id)}
              className={cx(
                'min-h-11 rounded-[8px] text-sm transition-colors',
                view === v.id ? 'bg-accent/15 font-semibold text-ink' : 'text-ink-muted',
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
