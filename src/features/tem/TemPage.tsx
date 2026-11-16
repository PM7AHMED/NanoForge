import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { downloadBlob, exportSvgAsPng } from '../../components/chart';
import { Button, ExportMenu, Ltr, Select } from '../../components/ui';
import { EXPERIMENTS } from '../../data/experiments';
import { HRTEM_LEVEL, TEM, type TemLevel } from '../../data/tem';
import { UVVIS } from '../../data/uvvis';
import {
  autoMeasure,
  chooseLevel,
  diameterFromPeak,
  diametersCsv,
  generateSpecimen,
  viewFor,
  type AutoMeasurement,
} from '../../engine/analysis';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';
import { useLabStore } from '../../store/labStore';
import { useRunStore } from '../../store/runStore';
import { usePeakTable, useMeasurement } from '../uvvis/useMeasurement';
import { aliquotLabel, defaultDilution, dilutionFactor, processAliquot, rangeOf, runSources } from '../uvvis/uvvisModel';
import { imagePngBlob } from './imageExport';
import { ImagePanel } from './ImagePanel';
import { MicroscopeSidebar, type ToolMode } from './MicroscopeSidebar';
import { ResultsPanel, type DataKind, type ResultsTab, type Shortage, type UvCompare } from './ResultsPanel';
import { fovLabel, magnificationLabel, sampleInput, type Ruler } from './temModel';
import { useTemImage } from './useTemImage';

/** Phone layout (< 768 px): one zone at a time. */
type MobileView = 'microscope' | 'image' | 'results';
const MOBILE_VIEWS: { id: MobileView; label: string }[] = [
  { id: 'microscope', label: 'المجهر' },
  { id: 'image', label: 'الصورة' },
  { id: 'results', label: 'النتائج' },
];

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export function TemPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const runs = useRunStore((s) => s.runs);
  const currentRunId = useRunStore((s) => s.currentId);
  const labExperiment = useLabStore((s) => s.experimentId);
  const sources = useMemo(() => runSources(runs), [runs]);

  // Which run: ?run=<id>, else the reactor's current run, else the newest saved run, else the default run.
  const requestedRun = searchParams.get('run');
  const requestedAliquot = searchParams.get('aliquot');
  const [sourceKey, setSourceKey] = useState<string>(() => {
    const byId = (id: string | null) => (id ? sources.find((s) => s.runId === id)?.key : undefined);
    return byId(requestedRun) ?? byId(currentRunId) ?? sources.find((s) => s.runId)?.key ?? `default:${labExperiment}`;
  });
  const source = sources.find((s) => s.key === sourceKey) ?? sources.find((s) => s.key === `default:${labExperiment}`)!;
  const metal = EXPERIMENTS[source.experimentId].metal;

  const [aliquotId, setAliquotId] = useState<string | null>(() =>
    requestedAliquot && source.aliquots.some((a) => a.id === requestedAliquot) ? requestedAliquot : (source.aliquots.at(-1)?.id ?? null),
  );
  const aliquot = source.aliquots.find((a) => a.id === aliquotId) ?? source.aliquots.at(-1) ?? null;
  // The magnification the user picked for the sample on the grid; otherwise its default (chooseLevel).
  const [picked, setPicked] = useState<{ key: string; level: TemLevel } | null>(null);
  const [hrtem, setHrtem] = useState(false);
  const [mode, setMode] = useState<ToolMode>('ruler');
  const [ruler, setRuler] = useState<Ruler | null>(null);
  const [manual, setManual] = useState<Ruler[]>([]);
  const [auto, setAuto] = useState<{ m: AutoMeasurement; level: TemLevel } | null>(null);
  const [kind, setKind] = useState<DataKind>('auto');
  const [tab, setTab] = useState<ResultsTab>('hist');
  const [mobile, setMobile] = useState<MobileView>('image');

  // A new run: its last aliquot (at its default magnification).
  const lastSource = useRef(source.key);
  useEffect(() => {
    if (lastSource.current === source.key) return;
    lastSource.current = source.key;
    setAliquotId(source.aliquots.at(-1)?.id ?? null);
    setHrtem(false);
  }, [source]);

  // A new aliquot on the grid: start measuring afresh.
  const aliquotKey = `${source.key}|${aliquot?.id ?? ''}`;
  const lastAliquot = useRef(aliquotKey);
  useEffect(() => {
    if (lastAliquot.current === aliquotKey) return;
    lastAliquot.current = aliquotKey;
    setRuler(null);
    setManual([]);
    setAuto(null);
  }, [aliquotKey]);

  const selectSource = (key: string) => {
    setSourceKey(key);
    const runId = sources.find((s) => s.key === key)?.runId;
    setSearchParams(runId ? { run: runId } : {}, { replace: true });
  };
  const selectAliquot = (id: string) => {
    setAliquotId(id);
    if (source.runId) setSearchParams({ run: source.runId, aliquot: id }, { replace: true });
  };

  // The aliquot's state: its stored snapshot, or (default runs) the simulation's state at its time.
  // The same measurement gives the UV-Vis estimate for the comparison.
  const { measurement, sameRun } = useMeasurement(source, dilutionFactor(defaultDilution(source.experimentId)));
  const spectrum = sameRun && aliquot ? (measurement?.spectra.find((s) => s.id === aliquot.id && s.t === aliquot.t) ?? null) : null;
  const state = aliquot?.state ?? spectrum?.state ?? null;
  const stateKey = state && aliquot ? JSON.stringify([aliquot.id, metal, state]) : null;
  const specimen = useMemo(() => {
    if (!stateKey || !aliquot || !state) return null;
    return generateSpecimen(sampleInput(aliquot.id, metal, state));
    // stateKey covers the aliquot, the metal and the state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);
  // Default magnification: the highest whose field holds enough particles to analyse.
  const fit = useMemo(() => (specimen && specimen.particles.length > 0 ? chooseLevel(specimen) : null), [specimen]);
  const level: TemLevel = picked?.key === aliquotKey ? picked.level : (fit?.level ?? 1);
  const setLevel = (l: TemLevel) => setPicked({ key: aliquotKey, level: l });
  const view = useMemo(() => (specimen ? viewFor(specimen, level) : null), [specimen, level]);
  const hrtemOn = hrtem && level === HRTEM_LEVEL;
  const { image, pending, error } = useTemImage(specimen, view, hrtemOn);

  const processed = useMemo(() => (spectrum && metal !== 'Pt' ? processAliquot(spectrum, rangeOf(metal), false) : null), [spectrum, metal]);
  const table = usePeakTable(metal, sameRun ? (measurement?.optics ?? null) : null, processed?.broadeningEv ?? null);
  const uv: UvCompare = (() => {
    if (!processed) return { kind: 'pending' };
    if (processed.status === 'aggregating' || processed.status === 'precipitated') {
      return { kind: 'none', reason: 'العيّنة متكتّلة، فلا يُقدَّر الحجم من طيفها: جدول Mie يفترض كرات منفردة.' };
    }
    const a = processed.analysis;
    if (a.kind !== 'peak') return { kind: 'none', reason: 'لا توجد قمة بلازمونية في طيف هذه العيّنة.' };
    if (!table) return { kind: 'pending' };
    return { kind: 'ok', estimate: diameterFromPeak(table, a.lambdaMax, UVVIS.sizeTable.tolerance.value), lambdaMax: a.lambdaMax };
  })();

  const target = TEM.manualTarget.value;
  const onRuler = (r: Ruler) => {
    setRuler(r);
    if (mode === 'count' && manual.length < target) {
      setManual([...manual, r]);
      setKind('manual');
    }
  };
  const runAuto = () => {
    if (!specimen || !view) return;
    setAuto({ m: autoMeasure(specimen, view), level });
    setKind('auto');
    if (tab === 'd111') setTab('hist');
  };

  // Run the automatic analysis once when a sample opens, so the results are never empty.
  // Measuring by hand stays available, and the button re-runs it at the current magnification.
  const autoRanFor = useRef<string | null>(null);
  useEffect(() => {
    if (!specimen || !view || specimen.particles.length === 0 || autoRanFor.current === aliquotKey) return;
    autoRanFor.current = aliquotKey;
    setAuto({ m: autoMeasure(specimen, view), level: view.level });
    // Once per aliquot: a change of magnification does not re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specimen, aliquotKey]);

  // The sample gives too few particles at every magnification (large particles or clusters).
  const shortage: Shortage | null =
    fit && !fit.enough
      ? {
          n: fit.analysable,
          field: fovLabel(fit.level),
          cause: fit.excludedAggregated > fit.analysable ? 'clusters' : 'size',
          dMedian: state?.dMedian ?? 0,
        }
      : null;

  const shownKind: DataKind = kind === 'auto' ? (auto ? 'auto' : 'manual') : manual.length > 0 ? 'manual' : 'auto';
  const diameters = useMemo(
    () => (shownKind === 'auto' ? (auto?.m.diameters ?? []) : manual.map((r) => r.length)),
    [shownKind, auto, manual],
  );
  const sourceNote =
    shownKind === 'auto' && auto
      ? `تحليل تلقائي عند ${magnificationLabel(auto.level)}: استُبعد ${auto.m.excludedEdge} لملامسة حافة الصورة و${auto.m.excludedAggregated} لأنها في تكتّلات. خطأ القياس المحاكى ±${formatNumber(TEM.measurementError.value, 1)} nm.`
      : manual.length > 0
        ? `قياس يدوي: ${manual.length} من ${formatNumber(target, 0)} جسيماً.`
        : null;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const histSvgRef = useRef<SVGSVGElement>(null);
  const fileBase = `nanoforge-tem-${metal}${aliquot ? `-${Math.round(aliquot.t)}s` : ''}`;
  const onImagePng = async () => {
    if (!canvasRef.current || !image) throw new Error('no image');
    downloadBlob(await imagePngBlob(canvasRef.current), `${fileBase}-${image.view.fov}nm${image.hrtem ? '-hrtem' : ''}.png`);
  };
  const onHistPng = async () => {
    if (tab !== 'hist') setTab('hist');
    for (let i = 0; i < 20 && !histSvgRef.current; i++) await nextFrame();
    if (!histSvgRef.current) throw new Error('no histogram');
    await exportSvgAsPng(histSvgRef.current, `${fileBase}-histogram.png`);
  };
  const onCsv = () =>
    downloadBlob(new Blob([diametersCsv(diameters, shownKind)], { type: 'text/csv;charset=utf-8' }), `${fileBase}-diameters.csv`);

  const empty = specimen !== null && specimen.particles.length === 0;

  return (
    <div data-metal={metal} className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Action bar */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="text-xl font-semibold md:text-title">
          المجهر الإلكتروني النافذ (<Ltr>TEM</Ltr>)
        </h1>
        <Select
          label={<span className="sr-only">التجربة المفحوصة</span>}
          value={source.key}
          options={sources.map((s) => ({ value: s.key, label: s.label }))}
          onChange={selectSource}
          className="w-full gap-0 sm:w-80"
        />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <ExportMenu
            items={[
              { id: 'image', label: <>الصورة مع مقياس الرسم <Ltr mono>PNG</Ltr></>, run: onImagePng, disabled: !image },
              { id: 'hist', label: <>المدرّج التكراري <Ltr mono>PNG</Ltr></>, run: onHistPng, disabled: diameters.length < 2 },
              { id: 'csv', label: <>الأقطار المقيسة <Ltr mono>CSV</Ltr></>, run: onCsv, disabled: diameters.length === 0 },
            ]}
          />
          <Button size="sm" variant="primary" onClick={runAuto} disabled={!specimen || empty}>
            تحليل تلقائي
          </Button>
        </div>
      </header>

      {/*
        Below 1280 px the sidebar and the results share the start column, so the micrograph keeps the
        whole main area (it stays large at every width from 768 px). From 1280 px the column wrapper
        dissolves (display: contents) and the three zones sit side by side: sidebar | image | results.
      */}
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="contents md:flex md:min-h-0 md:w-[300px] md:shrink-0 md:flex-col md:gap-3 xl:contents">
        <MicroscopeSidebar
          aliquots={source.aliquots.map((a) => ({
            id: a.id,
            label: aliquotLabel(a.t),
            status: a.state?.status ?? (sameRun ? (measurement?.spectra.find((s) => s.id === a.id)?.state.status ?? null) : null),
          }))}
          aliquotId={aliquot?.id ?? null}
          onAliquot={selectAliquot}
          level={level}
          onLevel={(l) => {
            setLevel(l);
            if (l !== HRTEM_LEVEL) setHrtem(false);
          }}
          hrtem={hrtem}
          onHrtem={setHrtem}
          mode={mode}
          onMode={setMode}
          manual={manual}
          onUndo={() => setManual(manual.slice(0, -1))}
          onClear={() => setManual([])}
          className={cx(
            'w-full md:min-h-0 md:shrink xl:max-h-full xl:w-[340px] xl:shrink-0 xl:self-start',
            mobile === 'microscope' ? 'flex' : 'max-md:hidden',
          )}
        />
          <ResultsPanel
            metal={metal}
            diameters={diameters}
            sourceNote={sourceNote}
            shortage={shortage}
            kind={shownKind}
            available={{ auto: auto !== null, manual: manual.length > 0 }}
            onKind={setKind}
            uv={uv}
            hrtemOn={hrtemOn}
            ruler={ruler}
            onEnableHrtem={() => {
              setLevel(HRTEM_LEVEL);
              setHrtem(true);
            }}
            tab={tab}
            onTab={setTab}
            histSvgRef={histSvgRef}
            className={cx(
              'md:min-h-[300px] md:flex-[1.4] xl:order-3 xl:min-w-[360px] xl:flex-1',
              mobile === 'results' ? 'max-md:min-w-0 max-md:flex-1' : 'max-md:hidden',
            )}
          />
        </div>
        <ImagePanel
          image={image}
          pending={pending || (!specimen && aliquot !== null)}
          error={error}
          empty={empty}
          status={state?.status ?? null}
          aliquotLabel={aliquot ? aliquotLabel(aliquot.t) : null}
          ruler={ruler}
          manual={manual}
          onRuler={onRuler}
          canvasRef={canvasRef}
          className={cx('flex-1 xl:order-2 xl:flex-[1.2]', mobile === 'image' ? '' : 'max-md:hidden')}
        />
      </div>

      {/* Phone: one zone at a time */}
      <nav aria-label="عرض الصفحة" className="shrink-0 pb-3 md:hidden">
        <div role="radiogroup" className="grid grid-cols-3 rounded-control bg-glass p-1">
          {MOBILE_VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={mobile === v.id}
              onClick={() => setMobile(v.id)}
              className={cx(
                'min-h-11 rounded-[8px] text-sm transition-colors',
                mobile === v.id ? 'bg-accent/15 font-semibold text-ink' : 'text-ink-muted',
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
