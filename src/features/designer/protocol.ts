import { EXPERIMENTS, type Experiment, type ReagentStep } from '../../data/experiments';
import { REAGENTS, type ReagentId } from '../../data/reagents';
import type { Stoichiometry } from '../../engine/analysis';
import type { OutcomePreview, OutcomeSample, ReagentAmount } from '../../engine/synthesis';
import type { Design } from '../../store/design';
import { formatNumber } from '../../lib/units';
import { fmtMg, fmtMin, fmtMl, fmtNm, fmtParam, fmtPercent, fmtRatio, fmtUmol, reagentShort } from './format';
import { STATUS_AR } from './warnings';

/**
 * Protocol templates of the three experiments, in Arabic. Quantities come
 * from the design and the stoichiometry; the "expected" part of each step
 * comes from the engine's outcome preview.
 */

export interface Swatch {
  hex: string;
  label: string;
}

export interface ProtocolStep {
  text: string;
  /** Safety or technique warning for this step. */
  caution?: string;
  /** Expected results of this step (from the engine). */
  expected: string[];
  swatches?: { caption: string; items: Swatch[] };
}

const PENDING = 'جارٍ حساب النتائج المتوقعة…';

interface Ctx {
  exp: Experiment;
  design: Design;
  stoich: Stoichiometry;
  preview: OutcomePreview | null;
}

function stepOf(exp: Experiment, id: ReagentId): ReagentStep {
  const s = exp.steps.find((x) => x.reagentId === id);
  if (!s) throw new Error(`${exp.id}: no reagent ${id}`);
  return s;
}

function amountOf(ctx: Ctx, id: ReagentId): ReagentAmount {
  const a = ctx.design.reagents[id];
  if (!a) throw new Error(`${ctx.exp.id}: no amount for ${id}`);
  return a;
}

const formula = reagentShort;
const vol = (ctx: Ctx, id: ReagentId) => fmtParam(amountOf(ctx, id).volume, stepOf(ctx.exp, id).volume);
const conc = (ctx: Ctx, id: ReagentId) =>
  fmtParam(amountOf(ctx, id).concentration, stepOf(ctx.exp, id).concentration);
/** "25 mL من محلول NaBH₄ (2 mM)" */
const solution = (ctx: Ctx, id: ReagentId) => `${vol(ctx, id)} من محلول ${formula(id)} (${conc(ctx, id)})`;

function weighLine(ctx: Ctx, id: ReagentId): string {
  const s = ctx.stoich.stocks.find((x) => x.reagentId === id);
  if (!s) return '';
  return `محلول ${formula(id)} (${conc(ctx, id)}): زِن ${fmtMg(s.massMg)} من ${REAGENTS[id].formula} وأذبه في ماء مقطّر حتى ${fmtMl(s.stockVolume)}.`;
}

function electronLine(ctx: Ctx): string {
  const e = ctx.stoich.electrons;
  if (!e) return '';
  const verdict = e.ratio >= 1 ? 'تكفي لاختزال كل الأيونات' : 'لا تكفي لاختزال كل الأيونات';
  return `مكافئات الإلكترونات (Electron equivalents): الإلكترونات التي يعطيها NaBH₄ ÷ اللازمة = ${fmtRatio(e.ratio)}، فهي ${verdict}.`;
}

function additionEndLine(ctx: Ctx, metalAr: string): string[] {
  const p = ctx.preview;
  if (!p) return [PENDING];
  const a = p.additionEnd;
  if (!a) return [`أُضيف المختزِل دفعةً واحدة. حالة المحلول في النهاية: ${STATUS_AR[p.final.status]}.`];
  return [`عند نهاية الإضافة (${fmtMin(a.t)}) اختُزل ${fmtPercent(a.X)} من أيونات ${metalAr}.`];
}

function progressionSwatches(ctx: Ctx): ProtocolStep['swatches'] {
  const p = ctx.preview;
  if (!p) return undefined;
  return {
    caption: 'لون المحلول في الدورق حسب النموذج (الزمن · نسبة الاختزال X)',
    items: [...p.progression, p.final].map((s) => ({
      hex: s.flaskHex,
      label: `${fmtMin(s.t)} · ${fmtPercent(s.X)}`,
    })),
  };
}

const peakText = (s: OutcomeSample) => (s.lambdaMax === null ? 'لا قمة' : `λmax ${fmtNm(s.lambdaMax)}`);

function aliquotSwatches(ctx: Ctx): ProtocolStep['swatches'] {
  const p = ctx.preview;
  if (!p) return undefined;
  return {
    caption: 'لون العيّنة المخفَّفة في الخلية حسب النموذج',
    items: p.aliquots.map((s) => ({ hex: s.vialHex, label: `${fmtMin(s.t)} · ${peakText(s)}` })),
  };
}

function finalLines(ctx: Ctx, withPeak: boolean): string[] {
  const p = ctx.preview;
  if (!p) return [PENDING];
  const f = p.final;
  const lines: string[] = [];
  if (withPeak) {
    lines.push(
      f.lambdaMax === null
        ? `بعد ${fmtMin(f.t)}: لا توجد قمة بلازمون في المدى المرئي.`
        : `بعد ${fmtMin(f.t)}: λmax = ${fmtNm(f.lambdaMax)}${f.fwhm === null ? '' : `، وعرض القمة FWHM = ${fmtNm(f.fwhm)}`}.`,
    );
  }
  lines.push(`القطر الوسيط d = ${fmtNm(f.dMedian)}، والانحراف المعياري الهندسي σg = ${formatNumber(f.sigmaG, 2)}.`);
  lines.push(`حالة المحلول: ${STATUS_AR[f.status]}.`);
  return lines;
}

function colourLine(text: string): string {
  return `راقب لون المحلول: ${text}.`;
}

function silver(ctx: Ctx): ProtocolStep[] {
  const { exp, stoich } = ctx;
  const nabh4 = amountOf(ctx, 'NaBH4');
  const { drops, sampleVolume, diluentVolume } = exp.dilution;
  const sample = drops ? `${formatNumber(drops.count.value, 0)} قطرات` : fmtMl(sampleVolume.value);
  return [
    {
      text: `حضّر المحاليل الأم (Stock solutions)، حجم كلٍّ منها ${fmtMl(ctx.design.stockVolumeL)}. يُحضَّر محلول NaBH₄ طازجاً قبل الاستعمال مباشرة.`,
      expected: exp.steps.map((s) => weighLine(ctx, s.reagentId)),
    },
    {
      text: `اخلط ${solution(ctx, 'AgNO3')} مع ${solution(ctx, 'MSA')} في دورق فيه قضيب تحريك مغناطيسي (Magnetic stir bar)، وشغّل التحريك.`,
      expected: [
        `نسبة MSA إلى الفضة: ${fmtRatio(stoich.stabilizerToMetal)} (mol/mol).`,
        `أيونات الفضة في الدورق: ${fmtUmol(stoich.metalMoles)}.`,
      ],
    },
    {
      text:
        nabh4.additionTime > 0
          ? `أضف ${solution(ctx, 'NaBH4')} ببطء، قطرةً قطرة، على مدى ${fmtMin(nabh4.additionTime)}.`
          : `أضف ${solution(ctx, 'NaBH4')} دفعةً واحدة.`,
      caution: 'لا تُضف NaBH₄ بسرعة: الإضافة السريعة ترفع pH فجأة وتُرسّب المعدن.',
      expected: [electronLine(ctx), ...additionEndLine(ctx, 'الفضة')],
    },
    {
      text: colourLine('شفاف ← أصفر فاتح ← أصفر داكن ← بني ← أسود (بحسب الورقة)'),
      expected: ctx.preview ? [] : [PENDING],
      swatches: progressionSwatches(ctx),
    },
    {
      text: `خذ عيّنة كل ${fmtMin(exp.aliquotInterval.value)} مدة ${fmtMin(exp.duration.value)}، وخفّف ${sample} منها في ${fmtMl(diluentVolume.value)} ماء.`,
      expected: ctx.preview ? [] : [PENDING],
      swatches: aliquotSwatches(ctx),
    },
    {
      text: 'قِس طيف الامتصاص UV-Vis لكل عيّنة.',
      expected: finalLines(ctx, true),
    },
  ];
}

function gold(ctx: Ctx): ProtocolStep[] {
  const { exp, stoich, design, preview } = ctx;
  const citrate = amountOf(ctx, 'citrate');
  const T = fmtParam(design.temperatureK, exp.temperature);
  const boiling = design.temperatureK >= exp.temperature.max - 0.5;
  const { sampleVolume, diluentVolume } = exp.dilution;
  const reducedAt = (minutes: number) => preview?.aliquots.find((a) => Math.abs(a.t - minutes * 60) < 1);
  const at10 = reducedAt(10);
  const at15 = reducedAt(15);
  return [
    {
      text: `سخّن ${solution(ctx, 'HAuCl4')} حتى ${boiling ? `الغليان (${T})` : T} مع التحريك.`,
      expected: [weighLine(ctx, 'HAuCl4'), `أيونات الذهب في الدورق: ${fmtUmol(stoich.metalMoles)}.`],
    },
    {
      text:
        citrate.additionTime > 0
          ? `أضف ${solution(ctx, 'citrate')} على مدى ${formatNumber(citrate.additionTime, 0)} s (الطريقة الأصلية: دفعةً واحدة).`
          : `أضف ${solution(ctx, 'citrate')} دفعةً واحدة.`,
      expected: [
        weighLine(ctx, 'citrate'),
        `نسبة السترات إلى الذهب: ${fmtRatio(stoich.reducerToMetal)} (mol/mol).`,
        preview ? `القطر النهائي حسب النموذج: ${fmtNm(preview.final.dMedian)}.` : PENDING,
      ],
    },
    {
      text: colourLine('أصفر باهت ← شبه عديم اللون ← رمادي/بنفسجي ← أحمر خمري'),
      expected: preview ? [] : [PENDING],
      swatches: progressionSwatches(ctx),
    },
    {
      text: 'استمر في الغليان 10–15 min، ثم برّد المحلول.',
      expected:
        at10 && at15
          ? [`نسبة الاختزال: ${fmtPercent(at10.X)} عند 10 min، و${fmtPercent(at15.X)} عند 15 min.`]
          : [PENDING],
    },
    {
      text: `خذ عيّنات، وخفّف كلاً منها (${fmtMl(sampleVolume.value)} في ${fmtMl(diluentVolume.value)} ماء)، ثم قِس طيف UV-Vis.`,
      expected: finalLines(ctx, true),
      swatches: aliquotSwatches(ctx),
    },
  ];
}

function platinum(ctx: Ctx): ProtocolStep[] {
  const { stoich } = ctx;
  const nabh4 = amountOf(ctx, 'NaBH4');
  return [
    {
      text: `حضّر محلول NaBH₄ (${conc(ctx, 'NaBH4')}) مثلَّجاً في حمّام ثلج، قبل الاستعمال مباشرة.`,
      expected: [weighLine(ctx, 'NaBH4')],
    },
    {
      text: `اخلط ${solution(ctx, 'H2PtCl6')} مع ${solution(ctx, 'citrate')}.`,
      expected: [
        weighLine(ctx, 'H2PtCl6'),
        weighLine(ctx, 'citrate'),
        `نسبة السترات إلى البلاتين: ${fmtRatio(stoich.stabilizerToMetal)} (mol/mol).`,
      ],
    },
    {
      text:
        nabh4.additionTime > 0
          ? `أضف ${solution(ctx, 'NaBH4')} قطرةً قطرة على مدى ${fmtMin(nabh4.additionTime)}.`
          : `أضف ${solution(ctx, 'NaBH4')} دفعةً واحدة.`,
      expected: [
        `نسبة NaBH₄ إلى البلاتين: ${fmtRatio(stoich.reducerToMetal)} (mol/mol).`,
        electronLine(ctx),
        ...additionEndLine(ctx, 'البلاتين'),
      ],
    },
    {
      text: colourLine('أصفر فاتح ← بني (أغمق كلما زاد التركيز)'),
      expected: ctx.preview ? [] : [PENDING],
      swatches: progressionSwatches(ctx),
    },
    {
      text: 'افحص الجسيمات بالمجهر الإلكتروني النافذ (TEM)، لأن طيف UV-Vis لا يعطي حجم جسيمات البلاتين.',
      expected: finalLines(ctx, true),
    },
  ];
}

export function buildProtocol(
  design: Design,
  stoich: Stoichiometry,
  preview: OutcomePreview | null,
): ProtocolStep[] {
  const ctx: Ctx = { exp: EXPERIMENTS[design.experimentId], design, stoich, preview };
  const steps =
    design.experimentId === 'ag-nabh4' ? silver(ctx) : design.experimentId === 'au-turkevich' ? gold(ctx) : platinum(ctx);
  return steps.map((s) => ({ ...s, expected: s.expected.filter((line) => line.length > 0) }));
}
