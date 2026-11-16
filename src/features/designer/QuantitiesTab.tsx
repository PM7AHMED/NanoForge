import { BidiText, Formula, NumUnit, Tooltip } from '../../components/ui';
import { STOCK_SIZING, type Experiment, type ReagentStep } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { REAGENTS, type ReagentId } from '../../data/reagents';
import { reactionFlask, type Stoichiometry } from '../../engine/analysis';
import { cx } from '../../lib/cx';
import { formatNumber, splitQuantity, toDisplay } from '../../lib/units';
import type { Design } from '../../store/design';
import { fmtMg, fmtMl, fmtMm, fmtParam, fmtRatio, fmtUmol, reagentShort } from './format';

/** A formatted quantity ("25 mL") rendered as number + dimmer unit. */
export function Qty({ text, className }: { text: string; className?: string }) {
  const { value, unit } = splitQuantity(text);
  return <NumUnit value={value} unit={unit} className={className} />;
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-ink-muted">
        <BidiText>{label}</BidiText>
      </dt>
      <dd className="text-xl leading-tight text-ink">
        <Qty text={value} />
      </dd>
      {hint ? (
        <dd className="text-xs text-ink-muted">
          <BidiText>{hint}</BidiText>
        </dd>
      ) : null}
    </div>
  );
}

/** Flask chooser for one stock solution: "تلقائي" (default flask) or a standard size. */
function StockSelect({
  reagentId,
  volume,
  auto,
  onChange,
}: {
  reagentId: ReagentId;
  volume: number;
  auto: boolean;
  onChange: (litres: number | null) => void;
}) {
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <select
        dir="ltr"
        aria-label={`حجم المحلول الأم: ${reagentShort(reagentId)}`}
        value={auto ? 'auto' : String(volume)}
        onChange={(e) => onChange(e.target.value === 'auto' ? null : Number(e.target.value))}
        className="nf-num min-h-8 max-w-full rounded-control border border-line bg-bg-raised px-1 text-xs text-ink hover:border-accent/50 sm:px-2 sm:text-sm"
      >
        <option value="auto">{auto ? fmtMl(volume) : 'تلقائي'}</option>
        {STOCK_SIZING.flasks.value
          .filter((f) => !(auto && Math.abs(f - volume) < 1e-12))
          .map((f) => (
            <option key={f} value={String(f)}>
              {fmtMl(f)}
            </option>
          ))}
      </select>
      {auto ? <span className="text-xs text-ink-muted">تلقائي</span> : null}
    </span>
  );
}

interface QuantitiesTabProps {
  experiment: Experiment;
  design: Design;
  stoich: Stoichiometry;
  /** Sets one reagent's stock volume, L; null returns it to the default flask. */
  onStockVolumeChange: (reagentId: ReagentId, litres: number | null) => void;
  /** Plain text instead of controls (printed sheet). */
  readOnly?: boolean;
}

/** Zero-width space: a line-break opportunity that prints nothing. */
const ZWSP = String.fromCharCode(0x200b);
const th ='px-1.5 pb-2 text-start text-xs font-medium text-ink-muted sm:px-3';
const td = 'px-1.5 py-2.5 align-middle sm:px-3';
const isReducer = (s: ReagentStep) => s.role === 'reducer' || s.role === 'reducer-stabilizer';
const isCapper = (s: ReagentStep) => s.role === 'stabilizer' || s.role === 'reducer-stabilizer';

/** The only place the stock volumes and masses appear. */
export function QuantitiesTab({ experiment, design, stoich, onStockVolumeChange, readOnly = false }: QuantitiesTabProps) {
  const metal = METALS[experiment.metal];
  const e = stoich.electrons;
  const reducer = experiment.steps.find(isReducer);
  const capper = experiment.steps.find(isCapper);
  const tiles: { label: string; value: string; hint?: string }[] = [];
  if (reducer && capper && reducer.reagentId === capper.reagentId) {
    tiles.push({
      label: `${reagentShort(reducer.reagentId)} ÷ ${metal.nameAr} (مختزل ومغلِّف)`,
      value: `${fmtRatio(stoich.reducerToMetal)} mol/mol`,
    });
  } else {
    if (reducer) {
      tiles.push({
        label: `${reagentShort(reducer.reagentId)} ÷ ${metal.nameAr}`,
        value: `${fmtRatio(stoich.reducerToMetal)} mol/mol`,
        hint: 'المختزِل',
      });
    }
    if (capper) {
      tiles.push({
        label: `${reagentShort(capper.reagentId)} ÷ ${metal.nameAr}`,
        value: `${fmtRatio(stoich.stabilizerToMetal)} mol/mol`,
        hint: 'العامل المُغلِّف',
      });
    }
  }
  if (e) {
    tiles.push({
      label: 'مكافئات الإلكترونات',
      value: `${fmtRatio(e.ratio)}×`,
      hint: `${formatNumber(toDisplay(e.supplied, 'µmol'), 0)} ÷ ${formatNumber(toDisplay(e.needed, 'µmol'), 0)} µmol e⁻`,
    });
  }
  const flask = reactionFlask(stoich.finalVolume);
  const fillPct = formatNumber(flask.fill * 100, 0);
  tiles.push(
    { label: 'الحجم النهائي', value: fmtMl(stoich.finalVolume) },
    {
      label: 'دورق التفاعل',
      value: `${formatNumber(toDisplay(flask.spec.capacity.value, 'mL'), 0)} mL`,
      hint: `مخروطي، يمتلئ إلى ${fillPct}%`,
    },
    { label: `تركيز ${metal.symbol} النهائي`, value: fmtMm(stoich.finalMetalConcentration) },
    { label: `كتلة ${metal.nameAr} النظرية`, value: fmtMg(stoich.theoreticalMetalMassMg) },
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="nf-hscroll">
<table className="w-full border-collapse text-sm nf-pin max-md:min-w-[34rem]">
        <thead>
          <tr className="border-b border-line">
            <th className={th}>المادة</th>
            <th className={cx(th, 'hidden sm:table-cell')}>التركيز</th>
            <th className={th}>الحجم</th>
            <th className={cx(th, 'hidden sm:table-cell')}>المول</th>
            <th className={th}>المحلول الأم</th>
            <th className={th}>
              <span>
                <span className="sm:hidden">الكتلة</span>
                <span className="hidden sm:inline">الكتلة المطلوب وزنها</span>{' '}
                <Tooltip content={<Formula tex="m = C \times V_\text{stock} \times M" />}>
                  <span aria-label="المعادلة" className="text-info">
                    ⓘ
                  </span>
                </Tooltip>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {experiment.steps.map((step) => {
            const r = REAGENTS[step.reagentId];
            const a = design.reagents[step.reagentId];
            const stock = stoich.stocks.find((s) => s.reagentId === step.reagentId);
            const moles = stoich.moles.find((m) => m.reagentId === step.reagentId);
            if (!a || !stock || !moles) return null;
            return (
              <tr key={step.reagentId} className="border-b border-white/[0.06] last:border-b-0">
                <td className={td}>
                  <span className="flex flex-col">
                    {/* Hydrates may break after "·" on narrow screens. */}
                    <BidiText className="text-xs text-ink sm:text-sm [&_.ltr-isolate]:whitespace-normal">
                      {r.formula.replace('·', `·${ZWSP}`)}
                    </BidiText>
                    <span className="text-xs text-ink-muted">{r.nameAr}</span>
                  </span>
                </td>
                <td className={cx(td, 'hidden sm:table-cell')}>
                  <Qty text={fmtParam(a.concentration, step.concentration)} />
                </td>
                <td className={td}>
                  <Qty text={fmtParam(a.volume, step.volume)} className={cx(stock.insufficient && 'text-warn')} />
                </td>
                <td className={cx(td, 'hidden sm:table-cell')}>
                  <Qty text={fmtUmol(moles.moles)} />
                </td>
                <td className={td}>
                  {readOnly ? (
                    <Qty text={fmtMl(stock.stockVolume)} />
                  ) : (
                    <StockSelect
                      reagentId={step.reagentId}
                      volume={stock.stockVolume}
                      auto={stock.stockVolumeAuto}
                      onChange={(v) => onStockVolumeChange(step.reagentId, v)}
                    />
                  )}
                </td>
                <td className={td}>
                  <span className="inline-flex items-baseline gap-1.5">
                    <Qty text={fmtMg(stock.massMg)} className="text-sm font-medium text-ink sm:text-base" />
                    {r.noteAr ? (
                      <Tooltip content={<BidiText>{r.noteAr}</BidiText>}>
                        <span aria-label="ملاحظة" className="text-xs text-info">
                          ⓘ
                        </span>
                      </Tooltip>
                    ) : null}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
</div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line px-3 pt-4 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
        {tiles.map((t) => (
          <Tile key={t.label} {...t} />
        ))}
      </dl>
    </div>
  );
}
