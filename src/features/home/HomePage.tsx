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

export function HomePage() {
  return (
    <div className="flex flex-col gap-12 sm:gap-16">
      <section className="flex flex-col gap-5">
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
