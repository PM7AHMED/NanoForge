import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { downloadBlob, exportSvgAsPng, RAMP_HUES, timeRamp, type ChartSeries } from '../../components/chart';
import { ExportMenu, Ltr, Select } from '../../components/ui';
import { EXPERIMENTS } from '../../data/experiments';
import { PRECURSOR_BANDS } from '../../data/synthesis';
import { cx } from '../../lib/cx';
import { useLabStore } from '../../store/labStore';
import { useRunStore } from '../../store/runStore';
import { DetailsPanel } from './DetailsPanel';
import { MeasureSidebar } from './MeasureSidebar';
import { SpectrumPanel } from './SpectrumPanel';
import { STATUS_AR, STATUS_TONE, statusNoteAr } from './texts';
import { PT_REFERENCE_ID, usePeakTable, useMeasurement } from './useMeasurement';
import {
  absorbanceAt,
  aliquotLabel,
  defaultDilution,
  dilutionFactor,
  processAliquot,
  rangeGrid,
  rangeOf,
  runSources,
  spectraCsv,
  type DilutionSetting,
  type MeasuredAliquot,
} from './uvvisModel';

/** Phone layout (< 768 px): one zone at a time. */
type MobileView = 'settings' | 'spectrum' | 'details';
const MOBILE_VIEWS: { id: MobileView; label: string }[] = [
  { id: 'settings', label: 'القياس' },
  { id: 'spectrum', label: 'الطيف' },
  { id: 'details', label: 'التحليل' },
];

/** Wavelength of the PtCl₆²⁻ band followed on /uvvis, nm. */
const PT_BAND_NM = PRECURSOR_BANDS.Pt?.center.value ?? Number.NaN;

export function UvVisPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const runs = useRunStore((s) => s.runs);
  const currentRunId = useRunStore((s) => s.currentId);
  const labExperiment = useLabStore((s) => s.experimentId);
  const sources = useMemo(() => runSources(runs), [runs]);

  // Which run: ?run=<id>, else the reactor's current run, else the newest saved run, else the default run.
  const requestedRun = searchParams.get('run');
  const requestedAliquot = searchParams.get('aliquot');
  const initialKey = () => {
    const byId = (id: string | null) => (id ? sources.find((s) => s.runId === id)?.key : undefined);
    return byId(requestedRun) ?? byId(currentRunId) ?? sources.find((s) => s.runId)?.key ?? `default:${labExperiment}`;
  };
  const [sourceKey, setSourceKey] = useState<string>(initialKey);
  const source = sources.find((s) => s.key === sourceKey) ?? sources.find((s) => s.key === `default:${labExperiment}`)!;
  const experiment = EXPERIMENTS[source.experimentId];
  const metal = experiment.metal;
  const range = useMemo(() => rangeOf(metal), [metal]);

  const [selected, setSelected] = useState<string[]>(() => source.aliquots.map((a) => a.id));
  const [focusedId, setFocusedId] = useState<string | null>(() =>
    requestedAliquot && source.aliquots.some((a) => a.id === requestedAliquot) ? requestedAliquot : null,
  );
  const [dilution, setDilution] = useState<DilutionSetting>(() => defaultDilution(source.experimentId));
  const [noise, setNoise] = useState(false);
  const [view, setView] = useState<MobileView>('spectrum');

  // A new run: select all its aliquots and use its experiment's dilution.
  const lastSource = useRef(source.key);
  useEffect(() => {
    if (lastSource.current === source.key) return;
    lastSource.current = source.key;
    setSelected(source.aliquots.map((a) => a.id));
    setFocusedId(null);
    setDilution(defaultDilution(source.experimentId));
  }, [source]);

  const selectSource = (key: string) => {
    setSourceKey(key);
    const runId = sources.find((s) => s.key === key)?.runId;
    setSearchParams(runId ? { run: runId } : {}, { replace: true });
  };

  const df = dilutionFactor(dilution);
  const { measurement, pending, error, sameRun } = useMeasurement(source, df);

  // Spectra on the instrument's range, with noise if asked, read with the paper's method.
  const colors = useMemo(() => {
    const [h, c] = RAMP_HUES[metal];
    return timeRamp(source.aliquots.length, h, c);
  }, [metal, source.aliquots.length]);
  // Spectra are matched to aliquots by id (and time), never by position.
  const { all, ptProgress } = useMemo(() => {
    if (!measurement || !sameRun) return { all: [] as MeasuredAliquot[], ptProgress: [] as { t: number; a: number }[] };
    const byId = new Map(measurement.spectra.map((s) => [s.id, s]));
    const processed = source.aliquots.flatMap((a) => {
      const s = byId.get(a.id);
      return s && s.t === a.t ? [processAliquot(s, range, noise)] : [];
    });
    const pt =
      metal === 'Pt'
        ? measurement.spectra
            .map((s) => {
              const shown = s.id === PT_REFERENCE_ID ? processAliquot(s, range, noise).shown : processed.find((p) => p.id === s.id)?.shown;
              return { t: s.t, a: shown ? absorbanceAt(shown, range, PT_BAND_NM) : Number.NaN };
            })
            .sort((x, y) => x.t - y.t)
        : [];
    return { all: processed, ptProgress: pt };
  }, [measurement, sameRun, metal, noise, source.aliquots, range]);

  const shown = all.filter((a) => selected.includes(a.id));
  const focused = shown.find((a) => a.id === focusedId) ?? shown.at(-1) ?? null;
  const table = usePeakTable(metal, sameRun ? (measurement?.optics ?? null) : null, focused?.broadeningEv ?? null);
  /** Time of the first NaCl addition at or before t, s. */
  const saltBefore = (t: number) => source.events.find((e) => e.type === 'addNaCl' && e.t <= t)?.t ?? null;
  const focusedNote = focused ? statusNoteAr(metal, focused.status, saltBefore(focused.t)) : null;
  const wl = useMemo(() => rangeGrid(range), [range]);
  const series: ChartSeries[] = shown.map((a) => ({
    id: a.id,
    label: a.label,
    color: colors[source.aliquots.findIndex((x) => x.id === a.id)] ?? '#ffffff',
    x: wl,
    y: a.shown,
    tag: a.status === 'normal' ? undefined : { text: STATUS_AR[a.status], tone: STATUS_TONE[a.status] },
  }));
  const aMax = shown.reduce((m, a) => Math.max(m, a.aMax), Number.NEGATIVE_INFINITY);

  const svgRef = useRef<SVGSVGElement>(null);
  const fileBase = `nanoforge-uvvis-${metal}`;
  const onCsv = () => downloadBlob(new Blob([spectraCsv(range, shown)], { type: 'text/csv;charset=utf-8' }), `${fileBase}.csv`);
  const onPng = async () => {
    if (!svgRef.current) throw new Error('no chart');
    await exportSvgAsPng(svgRef.current, `${fileBase}.png`);
  };

  const measureKey = `${source.key}|${df}|${selected.join(',')}`;
  const cuvetteHex = focused?.hex ?? null;

  return (
    <div data-metal={metal} className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Action bar */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="text-xl font-semibold md:text-title">مطيافية UV-Vis</h1>
        <Select
          label={<span className="sr-only">التجربة المقيسة</span>}
          value={source.key}
          options={sources.map((s) => ({ value: s.key, label: s.label }))}
          onChange={selectSource}
          className="w-full gap-0 sm:w-80"
        />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <ExportMenu
            primary
            items={[
              { id: 'csv', label: <>الأطياف كملف <Ltr mono>CSV</Ltr></>, run: onCsv, disabled: shown.length === 0 },
              { id: 'png', label: <>الرسم كصورة <Ltr mono>PNG</Ltr></>, run: onPng, disabled: shown.length === 0 },
            ]}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-4">
        <MeasureSidebar
          aliquots={source.aliquots.map((a, i) => ({
            id: a.id,
            label: aliquotLabel(a.t),
            color: colors[i] ?? '#ffffff',
            hex: all.find((x) => x.id === a.id)?.hex ?? null,
          }))}
          selected={selected}
          onSelected={setSelected}
          dilution={dilution}
          onDilution={setDilution}
          noise={noise}
          onNoise={setNoise}
          range={range}
          cuvetteHex={cuvetteHex}
          measureKey={measureKey}
          busy={pending}
          className={cx(
            'w-full md:max-h-full md:w-[300px] md:shrink-0 md:self-start xl:w-[340px]',
            view === 'settings' ? 'flex' : 'max-md:hidden',
          )}
        />

        <div className={cx('min-h-0 min-w-0 flex-1 flex-col gap-3', view === 'settings' ? 'hidden md:flex' : 'flex')}>
          <SpectrumPanel
            range={range}
            series={series}
            focused={focused}
            statusNote={focusedNote}
            onFocus={setFocusedId}
            aMax={aMax}
            pending={pending}
            error={error}
            svgRef={svgRef}
            className={cx('flex-1', view === 'spectrum' ? '' : 'max-md:hidden')}
          />
          <DetailsPanel
            metal={metal}
            focused={focused}
            all={all}
            ptProgress={ptProgress}
            table={table}
            range={range}
            runId={source.runId}
            className={cx('md:h-[240px] md:shrink-0', view === 'details' ? 'max-md:flex-1' : 'max-md:hidden')}
          />
        </div>
      </div>

      {/* Phone: one zone at a time */}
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
