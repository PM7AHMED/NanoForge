import type { ReactNode } from 'react';
import {
  Badge,
  BidiText,
  Formula,
  GlassPanel,
  Ltr,
  ParamSlider,
  StatReadout,
  Tooltip,
  WarningBanner,
} from '../../components/ui';
import { STOCK_VOLUME, type Experiment } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { REAGENTS } from '../../data/reagents';
import { MODEL_LABELS_AR } from '../../data/synthesis';
import type { Stoichiometry } from '../../engine/analysis';
import type { OutcomePreview } from '../../engine/synthesis';
import { cx } from '../../lib/cx';
import { formatNumber, fromDisplay, toDisplay, toDisplayDelta } from '../../lib/units';
import { fmtMg, fmtMin, fmtMl, fmtMm, fmtNm, fmtParam, fmtRatio, fmtUmol } from './format';
import { STATUS_AR, type DesignBanner } from './warnings';

function Section({ title, children, aside }: { title: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-ink">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** One label–value row; the value is a left-to-right number with its unit. */
function Row({ label, value, hint }: { label: ReactNode; value: string; hint?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="min-w-0 text-ink-muted">{label}</dt>
      <dd className="flex shrink-0 items-baseline gap-1.5">
        <Ltr mono className="text-ink">
          {value}
        </Ltr>
        {hint}
      </dd>
    </div>
  );
}

export function Swatch({ hex, size = 'md', label }: { hex: string; size?: 'sm' | 'md' | 'lg'; label?: string }) {
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cx(
        'nf-swatch inline-block shrink-0 rounded-full border border-white/25',
        size === 'sm' && 'h-6 w-6',
        size === 'md' && 'h-9 w-9',
        size === 'lg' && 'h-14 w-14',
      )}
      style={{ backgroundColor: hex, boxShadow: `0 0 18px -4px ${hex}` }}
    />
  );
}

interface CalcPanelProps {
  experiment: Experiment;
  stoich: Stoichiometry;
  stockVolumeL: number;
  onStockVolumeChange: (litres: number) => void;
  preview: OutcomePreview | null;
  pending: boolean;
  error: boolean;
  banners: DesignBanner[];
}

/** Left panel: live quantities, outcome preview and warnings. */
export function CalcPanel({
  experiment,
  stoich,
  stockVolumeL,
  onStockVolumeChange,
  preview,
  pending,
  error,
  banners,
}: CalcPanelProps) {
  const metal = METALS[experiment.metal];
  const stepOf = (id: string) => experiment.steps.find((s) => s.reagentId === id);
  const roleLabel = (role: string) =>
    role === 'precursor'
      ? 'المادة الأولية'
      : role === 'stabilizer'
        ? 'العامل المُغلِّف'
        : role === 'reducer-stabilizer'
          ? 'المختزِل والمُغلِّف'
          : 'المختزِل';
  const u = STOCK_VOLUME.displayUnit;
  const final = preview?.final;

  return (
    <GlassPanel as="section" aria-labelledby="calc-heading" className="flex flex-col gap-4">
      <h2 id="calc-heading" className="text-lg font-semibold">
        الحسابات
      </h2>

      <Section title="المحاليل الأم (Stock solutions)">
        <ParamSlider
          label="حجم كل محلول أم"
          value={toDisplay(stockVolumeL, u)}
          min={toDisplay(STOCK_VOLUME.min, u)}
          max={toDisplay(STOCK_VOLUME.max, u)}
          step={toDisplayDelta(STOCK_VOLUME.step, u)}
          unit={u}
          onChange={(v) => onStockVolumeChange(fromDisplay(v, u))}
        />
        <p className="text-xs text-ink-muted">
          الكتلة المطلوب وزنها: <Formula tex="m = C \times V_\text{stock} \times M" />
        </p>
        <dl className="flex flex-col gap-1.5">
          {stoich.stocks.map((s) => {
            const r = REAGENTS[s.reagentId];
            const step = stepOf(s.reagentId);
            return (
              <Row
                key={s.reagentId}
                label={
                  <span className="flex flex-wrap items-baseline gap-x-1.5">
                    <Ltr className="text-ink">{r.formula}</Ltr>
                    {step ? <Ltr mono className="text-xs">{fmtParam(s.concentration, step.concentration)}</Ltr> : null}
                  </span>
                }
                value={fmtMg(s.massMg)}
                hint={
                  r.noteAr ? (
                    <Tooltip content={<BidiText>{r.noteAr}</BidiText>}>
                      <span className="text-xs text-info">؟</span>
                    </Tooltip>
                  ) : null
                }
              />
            );
          })}
        </dl>
      </Section>

      <Section title="كميات التفاعل">
        <dl className="flex flex-col gap-1.5">
          {stoich.moles.map((m) => (
            <Row
              key={m.reagentId}
              label={
                <span>
                  {roleLabel(m.role)} <Ltr className="text-ink">{REAGENTS[m.reagentId].formula}</Ltr>
                </span>
              }
              value={fmtUmol(m.moles)}
            />
          ))}
        </dl>
        <dl className="flex flex-col gap-1.5 border-t border-line/60 pt-2">
          <Row
            label={<BidiText>{`نسبة المختزِل إلى المعدن (Molar ratio)`}</BidiText>}
            value={`${fmtRatio(stoich.reducerToMetal)} mol/mol`}
          />
          <Row label="نسبة العامل المُغلِّف إلى المعدن" value={`${fmtRatio(stoich.stabilizerToMetal)} mol/mol`} />
          {stoich.electrons ? (
            <>
              <Row
                label={<BidiText>إلكترونات NaBH₄ المتاحة (8 لكل BH₄⁻)</BidiText>}
                value={fmtUmol(stoich.electrons.supplied).replace('µmol', 'µmol e⁻')}
              />
              <Row
                label={<BidiText>{`الإلكترونات اللازمة لاختزال ${metal.symbol}`}</BidiText>}
                value={fmtUmol(stoich.electrons.needed).replace('µmol', 'µmol e⁻')}
              />
              <Row
                label={<BidiText>مكافئات الإلكترونات (Electron equivalents)</BidiText>}
                value={`${fmtRatio(stoich.electrons.ratio)}×`}
              />
            </>
          ) : null}
        </dl>
      </Section>

      <Section title="الناتج النظري">
        <dl className="flex flex-col gap-1.5">
          <Row label="الحجم النهائي" value={fmtMl(stoich.finalVolume)} />
          <Row label={<BidiText>{`تركيز ${metal.symbol} النهائي`}</BidiText>} value={fmtMm(stoich.finalMetalConcentration)} />
          <Row label={`كتلة ${metal.nameAr} النظرية`} value={fmtMg(stoich.theoreticalMetalMassMg)} />
        </dl>
      </Section>

      <Section
        title="معاينة النتيجة"
        aside={
          <Badge tone="approx">
            <span aria-hidden="true">≈</span>
            {MODEL_LABELS_AR.empirical}
          </Badge>
        }
      >
        <div aria-live="polite" aria-busy={pending} className={cx('flex flex-col gap-3 transition-opacity', pending && 'opacity-60')}>
          {error ? (
            <WarningBanner tone="danger">تعذّر تشغيل النموذج. غيّر أحد المتغيّرات للمحاولة مرة أخرى.</WarningBanner>
          ) : final ? (
            <>
              <div className="flex items-center gap-3">
                <Swatch hex={final.flaskHex} size="lg" label={`لون المحلول ${final.flaskHex}`} />
                <div className="flex flex-col">
                  <span className="text-xs text-ink-muted">
                    <BidiText>{`لون المحلول في الدورق بعد ${fmtMin(final.t)}`}</BidiText>
                  </span>
                  <span className="text-base font-semibold text-ink">{STATUS_AR[final.status]}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <StatReadout label="القطر النهائي d" value={formatNumber(final.dMedian, 1)} unit="nm" isApproximate size="sm" />
                <StatReadout label="σg" value={formatNumber(final.sigmaG, 2)} isApproximate size="sm" />
                <StatReadout
                  label="λmax"
                  value={final.lambdaMax === null ? 'لا قمة' : formatNumber(final.lambdaMax, 0)}
                  unit={final.lambdaMax === null ? undefined : 'nm'}
                  isApproximate
                  size="sm"
                />
                <StatReadout label="نسبة الاختزال" value={formatNumber(final.X * 100, 1)} unit="%" size="sm" />
              </div>
              {final.lambdaMax === null && experiment.metal === 'Pt' ? (
                <p className="text-xs text-ink-faint">
                  <BidiText>{`جسيمات البلاتين لا تعطي قمة بلازمون في المرئي، والحجم يُقاس بـ TEM (${fmtNm(final.dMedian)}).`}</BidiText>
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-ink-muted">جارٍ تشغيل النموذج…</p>
          )}
        </div>
      </Section>

      {banners.length > 0 ? (
        <div className="flex flex-col gap-2">
          {banners.map((b) => (
            <WarningBanner key={b.key} tone={b.tone} title={b.title} live>
              {b.message}
            </WarningBanner>
          ))}
        </div>
      ) : null}
    </GlassPanel>
  );
}
