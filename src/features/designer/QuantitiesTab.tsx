import { BidiText, Formula, NumUnit, ParamSlider, Tooltip } from '../../components/ui';
import { STOCK_VOLUME, type Experiment } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { REAGENTS } from '../../data/reagents';
import type { Stoichiometry } from '../../engine/analysis';
import { cx } from '../../lib/cx';
import { formatNumber, fromDisplay, splitQuantity, toDisplay, toDisplayDelta } from '../../lib/units';
import type { Design } from '../../store/design';
import { fmtMg, fmtMl, fmtMm, fmtParam, fmtRatio, fmtUmol } from './format';

/** A formatted quantity ("25 mL") rendered as number + dimmer unit. */
export function Qty({ text, className }: { text: string; className?: string }) {
  const { value, unit } = splitQuantity(text);
  return <NumUnit value={value} unit={unit} className={className} />;
}

function Tile({ label, value, unit, hint }: { label: string; value: string; unit?: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-ink-muted">
        <BidiText>{label}</BidiText>
      </dt>
      <dd className="text-xl leading-tight text-ink">
        <NumUnit value={value} unit={unit} />
      </dd>
      {hint ? (
        <p className="text-xs text-ink-muted">
          <BidiText>{hint}</BidiText>
        </p>
      ) : null}
    </div>
  );
}

interface QuantitiesTabProps {
  experiment: Experiment;
  design: Design;
  stoich: Stoichiometry;
  onStockVolumeChange: (litres: number) => void;
  /** Hides the stock-volume control (printed sheet). */
  readOnly?: boolean;
}

const th = 'px-3 pb-2 text-start text-xs font-medium text-ink-muted';
const td = 'px-3 py-2.5 align-baseline';

/** The only place the stock masses appear. */
export function QuantitiesTab({ experiment, design, stoich, onStockVolumeChange, readOnly = false }: QuantitiesTabProps) {
  const metal = METALS[experiment.metal];
  const u = STOCK_VOLUME.displayUnit;
  const e = stoich.electrons;
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        {readOnly ? null : (
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <ParamSlider
              compact
              className="w-full max-w-xs"
              label="حجم كل محلول أم"
              value={toDisplay(design.stockVolumeL, u)}
              min={toDisplay(STOCK_VOLUME.min, u)}
              max={toDisplay(STOCK_VOLUME.max, u)}
              step={toDisplayDelta(STOCK_VOLUME.step, u)}
              unit={u}
              onChange={(v) => onStockVolumeChange(fromDisplay(v, u))}
            />
            <p className="text-xs text-ink-muted">
              الكتلة المطلوب وزنها <Formula tex="m = C \times V_\text{stock} \times M" />
            </p>
          </div>
        )}
        <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>المادة</th>
                <th className={th}>التركيز</th>
                <th className={th}>الحجم</th>
                <th className={cx(th, 'hidden sm:table-cell')}>المول</th>
                <th className={th}>
                  الكتلة للمحلول الأم <Qty text={fmtMl(design.stockVolumeL)} className="font-normal" />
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
                        <BidiText className="text-ink">{r.formula}</BidiText>
                        <span className="text-xs text-ink-muted">{r.nameAr}</span>
                      </span>
                    </td>
                    <td className={td}>
                      <Qty text={fmtParam(a.concentration, step.concentration)} />
                    </td>
                    <td className={td}>
                      <Qty text={fmtParam(a.volume, step.volume)} className={cx(stock.insufficient && 'text-warn')} />
                    </td>
                    <td className={cx(td, 'hidden sm:table-cell')}>
                      <Qty text={fmtUmol(moles.moles)} />
                    </td>
                    <td className={td}>
                      <span className="flex items-baseline gap-1.5">
                        <Qty text={fmtMg(stock.massMg)} className="text-base font-medium text-ink" />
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

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        <Tile label="المختزِل ÷ المعدن" value={fmtRatio(stoich.reducerToMetal)} unit="mol/mol" />
        <Tile label="المُغلِّف ÷ المعدن" value={fmtRatio(stoich.stabilizerToMetal)} unit="mol/mol" />
        {e ? (
          <Tile
            label="مكافئات الإلكترونات"
            value={`${fmtRatio(e.ratio)}×`}
            hint={`${formatNumber(e.supplied * 1e6, 0)} ÷ ${formatNumber(e.needed * 1e6, 0)} µmol e⁻`}
          />
        ) : (
          <Tile label="مكافئات الإلكترونات" value="—" hint="لا ينطبق: المختزِل هو السترات" />
        )}
      </dl>

      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        {[
          ['الحجم النهائي', fmtMl(stoich.finalVolume)],
          [`تركيز ${metal.symbol} النهائي`, fmtMm(stoich.finalMetalConcentration)],
          [`كتلة ${metal.nameAr} النظرية`, fmtMg(stoich.theoreticalMetalMassMg)],
        ].map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-2">
            <dt className="text-ink-muted">
              <BidiText>{label as string}</BidiText>
            </dt>
            <dd>
              <Qty text={value as string} className="text-ink" />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
