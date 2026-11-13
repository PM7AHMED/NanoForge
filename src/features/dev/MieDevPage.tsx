import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Badge,
  GlassPanel,
  Ltr,
  ParamSlider,
  Select,
  StatReadout,
  WarningBanner,
} from '../../components/ui';
import { DAMPING_A } from '../../data/drude';
import { EXPERIMENT_IDS, EXPERIMENTS, precursorOf } from '../../data/experiments';
import { METAL_IDS, METALS, type MetalId } from '../../data/metals';
import { findLambdaMax, type Spectrum } from '../../engine/mie';
import { formatNumber } from '../../lib/units';
import { mieWorker } from '../../workers/mieClient';

/**
 * TEMPORARY check page for the Mie engine (prompt 2). Hidden route,
 * development builds only. Monodisperse spheres (σg = 1); concentration and
 * dilution are the defaults of each metal's experiment.
 */

function experimentFor(metal: MetalId) {
  const id = EXPERIMENT_IDS.find((e) => EXPERIMENTS[e].metal === metal);
  if (!id) throw new Error(`no experiment for ${metal}`);
  return EXPERIMENTS[id];
}

/** Metal concentration if all precursor is reduced, mol/L, and the measurement dilution factor. */
function measurementConditions(metal: MetalId) {
  const exp = experimentFor(metal);
  const p = precursorOf(exp);
  const totalVolume = exp.steps.reduce((sum, s) => sum + s.volume.default, 0);
  const metalMolPerL = (p.volume.default * p.concentration.default) / totalVolume;
  const { sampleVolume, diluentVolume } = exp.dilution;
  const dilutionFactor = (sampleVolume.value + diluentVolume.value) / sampleVolume.value;
  return { metalMolPerL, dilutionFactor };
}

const PLOT = { w: 640, h: 300, padL: 52, padR: 16, padT: 16, padB: 40 };

function SpectrumPlot({ data, peakWl }: { data: Spectrum; peakWl: number | null }) {
  const { w, h, padL, padR, padT, padB } = PLOT;
  const xMin = 200;
  const xMax = 900;
  const yMax = Math.max(...data.absorbance) * 1.08 || 1;
  const sx = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * (w - padL - padR);
  const sy = (y: number) => padT + (1 - y / yMax) * (h - padT - padB);

  const path = Array.from(data.wl, (x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(data.absorbance[i] as number).toFixed(1)}`).join('');
  const xTicks = [200, 300, 400, 500, 600, 700, 800, 900];
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);

  return (
    <svg
      direction="ltr"
      viewBox={`0 0 ${w} ${h}`}
      className="h-auto w-full"
      role="img"
      aria-label="طيف الامتصاص"
    >
      {yTicks.map((y) => (
        <g key={y}>
          <line x1={padL} x2={w - padR} y1={sy(y)} y2={sy(y)} className="stroke-white/10" />
          <text x={padL - 8} y={sy(y) + 4} textAnchor="end" className="fill-ink-faint font-mono text-[11px]">
            {formatNumber(y, 2)}
          </text>
        </g>
      ))}
      {xTicks.map((x) => (
        <text key={x} x={sx(x)} y={h - padB + 18} textAnchor="middle" className="fill-ink-faint font-mono text-[11px]">
          {x}
        </text>
      ))}
      <text x={(padL + w - padR) / 2} y={h - 6} textAnchor="middle" className="fill-ink-muted font-mono text-[11px]">
        λ (nm)
      </text>
      {peakWl !== null ? (
        <line
          x1={sx(peakWl)}
          x2={sx(peakWl)}
          y1={padT}
          y2={h - padB}
          strokeDasharray="4 4"
          className="stroke-accent/70"
        />
      ) : null}
      <path d={path} fill="none" strokeWidth={2} className="stroke-accent" />
    </svg>
  );
}

export function MieDevPage() {
  const [metal, setMetal] = useState<MetalId>('Au');
  const [diameter, setDiameter] = useState(15);
  const [result, setResult] = useState<{ data: Spectrum; ms: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);

  const conditions = useMemo(() => measurementConditions(metal), [metal]);

  useEffect(() => {
    const id = ++request.current;
    const t0 = performance.now();
    mieWorker()
      .spectrum({
        metal,
        dMedian: diameter,
        sigmaG: 1,
        metalMolPerL: conditions.metalMolPerL,
        pathCm: 1,
        dilutionFactor: conditions.dilutionFactor,
        dampingA: DAMPING_A.default,
      })
      .then((data) => {
        if (id === request.current) {
          setResult({ data, ms: performance.now() - t0 });
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (id === request.current) setError(String(err));
      });
  }, [metal, diameter, conditions]);

  const peak = result ? findLambdaMax(result.data.wl, result.data.absorbance, 300, 900) : null;

  return (
    <div data-metal={metal} className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">فحص محرك Mie</h1>
          <Badge tone="info">صفحة مؤقتة للتطوير</Badge>
        </div>
        <p className="text-ink-muted">
          طيف الامتصاص لجسيمات كروية متماثلة الحجم في الماء، محسوب بنظرية Mie. للفحص البصري فقط.
        </p>
      </header>

      <GlassPanel className="grid gap-5 md:grid-cols-2">
        <Select
          label="المعدن"
          value={metal}
          onChange={setMetal}
          options={METAL_IDS.map((id) => ({ value: id, label: `${METALS[id].nameAr} (${id})` }))}
        />
        <ParamSlider
          label="قطر الجسيم"
          value={diameter}
          onChange={setDiameter}
          min={1}
          max={100}
          step={0.5}
          unit="nm"
        />
      </GlassPanel>

      <GlassPanel className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <StatReadout
            label="قمة الامتصاص λmax"
            value={peak ? formatNumber(peak.wl, 1) : 'لا توجد قمة'}
            unit={peak ? 'nm' : undefined}
          />
          <StatReadout label="الامتصاصية عند القمة" value={peak ? formatNumber(peak.value, 3) : '—'} />
          <StatReadout
            label="معامل التخميد A"
            value={formatNumber(DAMPING_A.default, 2)}
            isApproximate={DAMPING_A.isApproximate}
          />
          <StatReadout label="زمن الحساب" value={result ? formatNumber(result.ms, 0) : '—'} unit="ms" size="sm" />
        </div>
        {error ? <WarningBanner tone="danger" title="خطأ في الحساب">{error}</WarningBanner> : null}
        {result ? <SpectrumPlot data={result.data} peakWl={peak?.wl ?? null} /> : null}
        <p className="text-xs leading-relaxed text-ink-faint">
          التركيز: <Ltr mono>{formatNumber(conditions.metalMolPerL * 1e3, 3)} mM</Ltr> من المعدن المختزَل
          كلياً، ومعامل التخفيف <Ltr mono>×{formatNumber(conditions.dilutionFactor, 1)}</Ltr>، وطول مسار
          الضوء <Ltr mono>1 cm</Ltr>، ومعامل الانكسار للماء <Ltr mono>1.333</Ltr>.
        </p>
        {metal !== 'Pt' ? (
          <WarningBanner tone="info" title="نموذج تجريبي معاير على المراجع">
            تصحيح الحجم للجسيمات الصغيرة (تخميد سطحي للإلكترونات) نموذج تجريبي؛ معامل A يُعاير في مرحلة لاحقة.
          </WarningBanner>
        ) : null}
      </GlassPanel>
    </div>
  );
}
