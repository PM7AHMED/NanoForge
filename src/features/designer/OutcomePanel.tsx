import { useId, useState, type ReactNode } from 'react';
import { Badge, BidiText, NumUnit } from '../../components/ui';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import type { OutcomePreview, OutcomeSample, SynthesisStatus } from '../../engine/synthesis';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';
import { fmtMin } from './format';
import { STATUS_AR, type DesignBanner } from './warnings';

const STATUS_TONE: Record<SynthesisStatus, 'ok' | 'approx' | 'danger'> = {
  normal: 'ok',
  incomplete: 'approx',
  aggregating: 'danger',
  precipitated: 'danger',
};

/** Erlenmeyer flask filled with the colloid's colour. */
export function FlaskSwatch({ hex, className }: { hex: string; className?: string }) {
  return (
    <svg viewBox="0 0 64 80" className={cx('nf-swatch shrink-0', className)} role="img" aria-label={`لون المحلول ${hex}`}>
      <path d="M24 6h16v22l18 38a6 6 0 0 1-5.4 8.6H11.4A6 6 0 0 1 6 66l18-38V6Z" fill="rgb(255 255 255 / 0.04)" />
      <path d="M16.5 44h31l10.5 22a6 6 0 0 1-5.4 8.6H11.4A6 6 0 0 1 6 66l10.5-22Z" fill={hex} />
      <path
        d="M24 6h16v22l18 38a6 6 0 0 1-5.4 8.6H11.4A6 6 0 0 1 6 66l18-38V6Z"
        fill="none"
        stroke="rgb(var(--nf-ink) / 0.45)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M21 6h22" stroke="rgb(var(--nf-ink) / 0.45)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-ink-muted">
        <BidiText>{label}</BidiText>
      </dt>
      <dd className="text-xl leading-tight text-ink">{children}</dd>
    </div>
  );
}

/** Time ticks of the colour strip, min. */
const TICKS_MIN = [0, 1, 5, 15, 30, 60];

/**
 * Flask colour from t = 0 to the end as one continuous strip. The axis is
 * √t so the fast early changes are visible next to a 30 min run.
 */
function ColourTimeline({ preview }: { preview: OutcomePreview }) {
  const end = preview.final.t;
  const samples: OutcomeSample[] = [
    ...preview.progression,
    ...(preview.additionEnd ? [preview.additionEnd] : []),
    ...preview.aliquots,
    preview.final,
  ]
    .filter((s, i, all) => all.findIndex((o) => o.t === s.t) === i)
    .sort((a, b) => a.t - b.t);
  const pos = (t: number) => (end > 0 ? Math.sqrt(Math.min(t, end) / end) * 100 : 0);
  const gradient = `linear-gradient(to right, ${samples.map((s) => `${s.flaskHex} ${pos(s.t).toFixed(2)}%`).join(', ')})`;
  const ticks = TICKS_MIN.filter((m) => m * 60 <= end + 1e-9);

  return (
    <figure className="flex flex-col gap-1.5">
      <figcaption className="flex items-baseline justify-between gap-3 text-xs text-ink-muted">
        <span>لون المحلول في الدورق مع الزمن</span>
        <span>محور الزمن غير خطي</span>
      </figcaption>
      <div dir="ltr" className="flex flex-col gap-1">
        <div
          className="nf-swatch h-7 rounded-control border border-white/15"
          style={{ backgroundImage: gradient }}
          role="img"
          aria-label={`تغيّر اللون من ${samples[0]?.flaskHex ?? ''} إلى ${preview.final.flaskHex} خلال ${fmtMin(end)}`}
        />
        <div className="relative h-4 text-xs text-ink-muted">
          {ticks.map((m, i) => (
            <span
              key={m}
              className={cx(
                'nf-num absolute top-0',
                i === 0 ? 'translate-x-0' : i === ticks.length - 1 && m * 60 === end ? '-translate-x-full' : '-translate-x-1/2',
              )}
              style={{ left: `${pos(m * 60)}%` }}
            >
              {formatNumber(m, 0)}
              {i === ticks.length - 1 ? ' min' : ''}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

/** All warnings as one compact banner; the causes open under "لماذا؟". */
function WarningSummary({ banners }: { banners: DesignBanner[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (banners.length === 0) return null;
  const danger = banners.some((b) => b.tone === 'danger');
  const titles = [...new Set(banners.map((b) => b.title))];
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col gap-2 rounded-control px-3 py-2 text-sm',
        danger ? 'bg-danger/10 text-danger' : 'bg-warn/10 text-warn',
      )}
    >
      <div className="flex items-center gap-2">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M10 2.8 18 16.5H2L10 2.8Z" strokeLinejoin="round" />
          <path d="M10 8v4M10 14.2v.1" strokeLinecap="round" />
        </svg>
        <p className="min-w-0 flex-1 font-medium">
          <BidiText>{titles.join(' · ')}</BidiText>
        </p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="shrink-0 rounded-control px-2 py-0.5 text-sm text-ink underline-offset-4 hover:underline"
        >
          {open ? 'إخفاء' : 'لماذا؟'}
        </button>
      </div>
      {open ? (
        <ul id={id} className="flex max-w-[65ch] flex-col gap-1 ps-6 text-ink">
          {banners.map((b) => (
            <li key={b.key} className="leading-relaxed">
              <BidiText>{b.message}</BidiText>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface OutcomePanelProps {
  preview: OutcomePreview | null;
  pending: boolean;
  error: boolean;
  banners: DesignBanner[];
  className?: string;
}

/** Top of the main area: what the design produces, always in view. */
export function OutcomePanel({ preview, pending, error, banners, className }: OutcomePanelProps) {
  const f = preview?.final;
  const dash = <NumUnit value="—" />;
  return (
    <section
      aria-labelledby="outcome-heading"
      className={cx('flex flex-col gap-3 rounded-panel border border-line bg-glass p-4 shadow-panel', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="outcome-heading" className="text-base font-semibold">
          {f ? <BidiText>{`النتيجة المتوقعة بعد ${fmtMin(f.t)}`}</BidiText> : 'النتيجة المتوقعة'}
        </h2>
        <div className="flex items-center gap-2">
          {pending ? <span className="text-xs text-ink-muted">جارٍ الحساب…</span> : null}
          <Badge tone="approx">
            <span aria-hidden="true">≈</span>
            {MODEL_LABELS_AR.empirical}
          </Badge>
        </div>
      </div>

      {error ? (
        <p className="text-sm text-danger">تعذّر تشغيل النموذج. غيّر أحد المتغيّرات للمحاولة مرة أخرى.</p>
      ) : !f || !preview ? (
        <p className="py-6 text-sm text-ink-muted">جارٍ تشغيل النموذج…</p>
      ) : (
        <div aria-live="polite" aria-busy={pending} className={cx('flex flex-col gap-3 transition-opacity', pending && 'opacity-60')}>
          <div className="flex items-center gap-5">
            <FlaskSwatch hex={f.flaskHex} className="h-20 w-16" />
            <dl className="grid max-w-4xl flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 md:grid-cols-5">
              <Tile label="القطر الوسيط d">
                <NumUnit value={formatNumber(f.dMedian, 1)} unit="nm" />
              </Tile>
              <Tile label="σg">
                <NumUnit value={formatNumber(f.sigmaG, 2)} />
              </Tile>
              <Tile label="λmax">
                {f.lambdaMax === null ? (
                  <span className="text-base text-ink-muted">لا قمة</span>
                ) : (
                  <NumUnit value={formatNumber(f.lambdaMax, 0)} unit="nm" />
                )}
              </Tile>
              <Tile label="FWHM">{f.fwhm === null ? dash : <NumUnit value={formatNumber(f.fwhm, 0)} unit="nm" />}</Tile>
              <Tile label="الحالة">
                <Badge tone={STATUS_TONE[f.status]} className="text-sm">
                  {STATUS_AR[f.status]}
                </Badge>
              </Tile>
            </dl>
          </div>
          <ColourTimeline preview={preview} />
        </div>
      )}
      <WarningSummary banners={banners} />
    </section>
  );
}
