import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui';
import { EXPERIMENTS } from '../../data/experiments';
import { cx } from '../../lib/cx';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { toDisplay } from '../../lib/units';
import { designToSimParams } from '../../store/design';
import { useLabStore } from '../../store/labStore';
import { useSimClock } from '../../store/simClock';
import { ExperimentSwitch } from '../designer/ParamsSidebar';
import { AliquotMenu } from './AliquotMenu';
import { ControlPanel } from './ControlPanel';
import { Fallback2D } from './Fallback2D';
import { reactorSetup } from './reactorSetup';
import { ReadingsPanel } from './ReadingsPanel';
import { detectRenderSupport, type RenderSupport } from './renderSupport';
import { additionOf, dropTimes, fmtClock, heatingDuration, rackSlots, temperatureAt } from './runModel';
import { SaltDialog } from './SaltDialog';
import { measureSafeArea } from './safeArea';
import type { RackVial } from './scene/Apparatus';
import type { CameraCommand, CameraView, SafeArea } from './scene/layout';
import { Timeline } from './Timeline';
import { useReactorRun } from './useReactorRun';

const ReactorCanvas = lazy(() => import('./scene/ReactorCanvas'));

/** Phone layout (< 768 px): the scene, with one panel at a time over it. */
type MobileView = 'scene' | 'control' | 'readings';
const MOBILE_VIEWS: { id: MobileView; label: string }[] = [
  { id: 'scene', label: 'المشهد' },
  { id: 'control', label: 'التحكم' },
  { id: 'readings', label: 'القراءات' },
];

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
  const phone = useMediaQuery('(max-width: 767px)');
  // The student may switch a capable device to the 2D drawing (and back); a forced 2D view stays 2D.
  const [prefer2d, setPrefer2d] = useState(false);
  const [camera, setCamera] = useState<CameraCommand | null>(null);
  const [view, setView] = useState<MobileView>('scene');
  const [laser, setLaser] = useState(false);
  const [saltOpen, setSaltOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const navigate = useNavigate();

  const run = useReactorRun(params, setup);
  const running = useSimClock((s) => s.running);
  const heatingS = heatingDuration(setup);
  const heatingTempC = useSimClock((s) => (s.simTime < 0 ? Math.round(toDisplay(temperatureAt(setup, s.simTime), '°C')) : null));
  const addition = useMemo(() => additionOf(setup, params), [setup, params]);
  const drops = useMemo(() => dropTimes(addition), [addition]);
  const vials: RackVial[] = useMemo(
    () => run.aliquots.map((a) => ({ id: a.id, hex: a.vialHex, label: fmtClock(a.t) })),
    [run.aliquots],
  );
  const slots = rackSlots(setup, vials.length);
  const selectedAliquot = run.aliquots.find((a) => a.id === selected) ?? null;
  const inspect = (kind: 'uvvis' | 'tem') => {
    if (!run.run || !selectedAliquot) return;
    const q = new URLSearchParams({ run: run.run.id, aliquot: selectedAliquot.id });
    navigate(`/${kind}?${q.toString()}`);
  };
  const menu = selectedAliquot ? (
    <AliquotMenu aliquot={selectedAliquot} onInspect={inspect} onClose={() => setSelected(null)} />
  ) : null;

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
  }, [view, support.mode, prefer2d]);

  const openReport = () => {
    useSimClock.getState().pause();
    navigate(run.run ? `/report?${new URLSearchParams({ run: run.run.id }).toString()}` : '/report');
  };

  const goTo = (v: CameraView) => setCamera((c) => ({ view: v, nonce: (c?.nonce ?? 0) + 1 }));

  const can3d = support.mode === '3d';
  const is3d = can3d && !prefer2d;
  return (
    <div data-metal={experiment.metal} className="flex min-h-0 flex-1 flex-col gap-3">
      <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="text-xl font-semibold md:text-title">المفاعل</h1>
        <ExperimentSwitch
          current={experimentId}
          onSelect={(id) => {
            useSimClock.getState().pause();
            setSelected(null);
            setExperimentId(id);
          }}
        />
        <div className="ms-auto flex items-center gap-2">
          {can3d ? (
            <Button size="sm" variant="ghost" className="md:hidden" aria-pressed={prefer2d} onClick={() => setPrefer2d((v) => !v)}>
              {prefer2d ? 'عرض ثلاثي الأبعاد' : 'عرض ثنائي الأبعاد'}
            </Button>
          ) : null}
          {is3d ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => goTo('overview')}>
                إعادة الكاميرا
              </Button>
              <Button size="sm" onClick={() => goTo('flask')}>
                اقترب من الدورق
              </Button>
            </>
          ) : null}
          <Button size="sm" variant="ghost" onClick={openReport}>
            تقرير التجربة
          </Button>
        </div>
      </header>

      <div ref={stageRef} className="relative min-h-0 flex-1 overflow-hidden rounded-panel border border-line bg-[#0b1220]">
        {is3d ? (
          <Suspense fallback={<p className="absolute inset-0 grid place-items-center text-sm text-ink-muted">جارٍ تحميل المشهد…</p>}>
            <ReactorCanvas
              setup={setup}
              frames={run.frames}
              addition={addition}
              dropTimes={drops}
              rackSlots={slots}
              vials={vials}
              selectedVial={selected}
              onSelectVial={setSelected}
              vialMenu={menu}
              laser={laser}
              running={running}
              camera={camera}
              safe={safe}
              phone={phone}
              onContextLost={() =>
                setSupport({ mode: '2d', reasonAr: 'توقّف الرسم ثلاثي الأبعاد، فيُعرض المفاعل رسماً ثنائي الأبعاد.' })
              }
            />
          </Suspense>
        ) : (
          <Fallback2D
            setup={setup}
            frames={run.frames}
            addition={addition}
            rackSlots={slots}
            vials={vials}
            selectedVial={selected}
            onSelectVial={setSelected}
            vialMenu={menu}
            laser={laser}
            reasonAr={prefer2d && can3d ? 'اخترت العرض ثنائي الأبعاد.' : support.reasonAr}
          />
        )}

        {/* Floating panels: HTML over the canvas; the gaps between them let the pointer reach the scene. */}
        <div className="pointer-events-none absolute inset-3 flex flex-col gap-3">
          {/* Phones: the open panel is a bottom sheet above the timeline. */}
          <div className="flex min-h-0 flex-1 items-start justify-between gap-3 max-md:items-end">
            <ControlPanel
              experiment={experiment}
              params={params}
              run={run}
              laser={laser}
              onLaser={setLaser}
              onSalt={() => setSaltOpen(true)}
              className={cx('max-h-full w-full max-md:max-h-[60%] md:w-[290px] xl:w-[320px]', view === 'control' ? 'flex' : 'max-md:hidden')}
            />
            <ReadingsPanel
              setup={setup}
              frames={run.frames}
              computing={run.computing}
              started={run.run !== null}
              log={run.log}
              laser={laser}
              className={cx('max-h-full w-full max-md:max-h-[60%] md:w-[250px] xl:w-[280px]', view === 'readings' ? 'flex' : 'max-md:hidden')}
            />
          </div>
          <div className="flex shrink-0 items-end gap-3">
            <Timeline
              durationS={run.durationS}
              heatingS={heatingS}
              heatingTempC={heatingTempC}
              scrubbable={run.frames.length > 0}
              onSkipHeating={run.skipHeating}
              className="min-w-0 flex-1"
            />
          </div>
        </div>
      </div>

      <SaltDialog open={saltOpen} currentMolPerL={saltOpen ? run.naclNow() : 0} onClose={() => setSaltOpen(false)} onAdd={run.addSalt} />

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
