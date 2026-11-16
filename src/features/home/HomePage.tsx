import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ApproxBadge, BidiText, Ltr, Tooltip } from '../../components/ui';
import { EXPERIMENT_IDS, EXPERIMENTS, type Experiment, type ExperimentId } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';

/**
 * Temporary colour swatches for the expected colloid colour.
 * Placeholders only: they are replaced by the colour engine (src/engine/color)
 * once it exists, and are not scientific values.
 */
const TEMP_SWATCH: Record<ExperimentId, string> = {
  'ag-nabh4': '#E3C23F',
  'au-turkevich': '#9C1F3D',
  // Pt: the colour engine's flask colour at the default settings after 30 min.
  'pt-nabh4': '#BE975A',
};

function expectedSize(experiment: Experiment): string {
  const { min, max } = experiment.expected.diameter;
  return min === max ? formatNumber(min) : `${formatNumber(min)}–${formatNumber(max)}`;
}

function ExperimentCard({ experiment }: { experiment: Experiment }) {
  const metal = METALS[experiment.metal];
  const { diameter, colorAr } = experiment.expected;

  return (
    <li className="flex">
      <Link
        to={`/designer?exp=${experiment.id}`}
        data-metal={metal.id}
        className={cx(
          'group flex w-full flex-col gap-5 rounded-panel border border-line bg-glass p-5 shadow-panel',
          'backdrop-blur-glass transition-colors hover:border-accent/50 hover:bg-glass-strong sm:p-6',
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-2xl font-semibold">{metal.nameAr}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">
              <BidiText>{experiment.methodAr}</BidiText>
            </p>
          </div>
          <Ltr mono className="shrink-0 text-3xl font-medium leading-none text-accent">
            {metal.symbol}
          </Ltr>
        </div>

        <dl className="mt-auto grid grid-cols-2 gap-4 border-t border-line pt-4">
          <div className="flex flex-col gap-1">
            <dt className="text-xs text-ink-muted">الحجم المتوقع</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <Ltr mono className="text-lg text-ink">
                {expectedSize(experiment)}
                <span className="ms-1 text-sm text-ink-muted">{diameter.unit}</span>
              </Ltr>
              {diameter.isApproximate ? (
                <Tooltip content="قيمة تقريبية مأخوذة من مرجع التجربة." focusable={false}>
                  <ApproxBadge />
                </Tooltip>
              ) : null}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-xs text-ink-muted">اللون المتوقع</dt>
            <dd className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-6 w-6 shrink-0 rounded-full border border-white/25"
                style={{
                  backgroundColor: TEMP_SWATCH[experiment.id],
                  boxShadow: `0 0 16px -2px ${TEMP_SWATCH[experiment.id]}`,
                }}
              />
              <BidiText className="text-base text-ink">{colorAr.value}</BidiText>
            </dd>
          </div>
        </dl>

        <span className="flex items-center gap-2 text-sm font-medium text-accent">
          افتح المصمّم
          <span aria-hidden="true" className="transition-transform group-hover:-translate-x-1">
            ←
          </span>
        </span>
      </Link>
    </li>
  );
}

function StageStrip() {
  const stages = ['صمّم', 'حضّر', 'افحص (UV-Vis / TEM)', 'قارن'];
  return (
    <ol
      aria-label="مراحل العمل في المختبر"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 text-base sm:text-lg"
    >
      {stages.map((stage, index) => (
        <Fragment key={index}>
          {index > 0 ? (
            <li aria-hidden="true" className="text-ink-faint">
              ←
            </li>
          ) : null}
          <li className="rounded-full border border-line bg-glass px-4 py-1.5 font-medium">
            <BidiText>{stage}</BidiText>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

/** Hero visual: one glowing vial per experiment, in the colloid colours of the cards below. Decorative. */
function HeroVials() {
  const vials = EXPERIMENT_IDS.map((id, i) => ({
    id,
    symbol: METALS[EXPERIMENTS[id].metal].symbol,
    color: TEMP_SWATCH[id],
    x: 70 + i * 110,
    // The middle vial stands a little taller.
    top: i === 1 ? 46 : 78,
  }));
  return (
    <svg viewBox="0 0 360 330" aria-hidden="true" className="h-auto w-full max-w-[420px]">
      <defs>
        <filter id="nf-hero-glow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
        <linearGradient id="nf-hero-glass" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="0.35" stopColor="#ffffff" stopOpacity="0.03" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="nf-hero-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.25" />
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      {/* Bench line */}
      <ellipse cx="180" cy="292" rx="165" ry="10" fill="#000" opacity="0.35" />
      {vials.map((v) => {
        const w = 56;
        const left = v.x - w / 2;
        const bottom = 280;
        const liquidTop = v.top + 64;
        const body = `M${left} ${v.top + 18} V${bottom - w / 2} a${w / 2} ${w / 2} 0 0 0 ${w} 0 V${v.top + 18}`;
        const liquid = `M${left + 3} ${liquidTop} V${bottom - w / 2} a${w / 2 - 3} ${w / 2 - 3} 0 0 0 ${w - 6} 0 V${liquidTop} Z`;
        return (
          <g key={v.id}>
            <ellipse cx={v.x} cy={(liquidTop + bottom) / 2} rx="46" ry="86" fill={v.color} opacity="0.55" filter="url(#nf-hero-glow)" />
            <path d={liquid} fill={v.color} />
            <path d={liquid} fill="url(#nf-hero-shade)" />
            <ellipse cx={v.x} cy={liquidTop} rx={w / 2 - 3} ry="5" fill={v.color} />
            <ellipse cx={v.x} cy={liquidTop} rx={w / 2 - 3} ry="5" fill="#fff" opacity="0.18" />
            <path d={`${body}`} fill="url(#nf-hero-glass)" stroke="rgb(232 238 247 / 0.45)" strokeWidth="1.6" />
            <rect x={left + 9} y={v.top + 30} width="5" height={bottom - v.top - 70} rx="2.5" fill="#fff" opacity="0.22" />
            <rect x={left - 4} y={v.top} width={w + 8} height="20" rx="5" fill="#2a3550" stroke="rgb(255 255 255 / 0.15)" />
            <text x={v.x} y="318" textAnchor="middle" fontSize="15" fill="rgb(159 173 194)" className="nf-num" direction="ltr">
              {v.symbol}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function HomePage() {
  return (
    <div className="flex flex-col gap-12 sm:gap-16">
      <section className="grid items-center gap-8 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <div className="flex flex-col gap-5">
        <p className="text-sm text-ink-muted">مقرر تقنية النانو · قسم هندسة المواد</p>
        <h1 className="flex flex-col gap-2">
          <Ltr className="self-start text-5xl font-bold tracking-tight sm:text-6xl">NanoForge</Ltr>
          <span className="text-2xl font-semibold text-ink sm:text-3xl">
            مختبر افتراضي لتحضير الجسيمات النانوية
          </span>
        </h1>
        <p className="max-w-2xl text-lg text-ink-muted">
          <BidiText>
            حضّر جسيمات الفضة والذهب والبلاتين النانوية (Nanoparticles) بالمحاكاة، ثم افحصها كما
            تفعل في مختبر حقيقي.
          </BidiText>
        </p>
        <StageStrip />
      </div>
      <div className="hidden justify-center md:flex">
        <HeroVials />
      </div>
      </section>

      <section aria-labelledby="experiments-heading" className="flex flex-col gap-5">
        <h2 id="experiments-heading" className="text-xl font-semibold">
          اختر تجربة
        </h2>
        <ul className="grid gap-4 md:grid-cols-3 md:gap-5">
          {EXPERIMENT_IDS.map((id) => (
            <ExperimentCard key={id} experiment={EXPERIMENTS[id]} />
          ))}
        </ul>
      </section>
    </div>
  );
}
