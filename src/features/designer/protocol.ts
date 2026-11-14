import { EXPERIMENTS, type Experiment, type ReagentStep } from '../../data/experiments';
import type { ReagentId } from '../../data/reagents';
import type { Stoichiometry } from '../../engine/analysis';
import type { OutcomePreview, ReagentAmount } from '../../engine/synthesis';
import type { Design } from '../../store/design';
import { formatNumber } from '../../lib/units';
import { fmtMin, fmtMl, fmtParam, fmtPercent, reagentShort } from './format';

/**
 * Protocol templates of the three experiments, in Arabic. Each step is one
 * short line plus number chips; the details, any caution and the expected
 * result (from the engine's outcome preview) show when the step is opened.
 * Stock masses are not repeated here: they live in the quantities table.
 */

/** One aliquot as it looks in the cuvette. */
export interface Vial {
  /** Time the aliquot is taken, s. */
  t: number;
  hex: string;
  /** Plasmon peak, nm; null when there is none. */
  lambdaMax: number | null;
}

export interface ProtocolStep {
  /** One short line (≈12 words at most). */
  title: string;
  /** Formatted quantities for this step, e.g. "25 mL", "1.5 min". */
  chips: string[];
  /** Full instruction, shown when the step is opened. */
  detail?: string;
  /** Safety or technique warning for this step. */
  caution?: string;
  /** Expected results of this step (from the engine). */
  expected: string[];
  /** Aliquots of this step, as mini cuvettes. */
  vials?: Vial[];
}

export const PENDING = 'جارٍ حساب النتائج المتوقعة…';
const SEE_PANEL = 'النتيجة النهائية في لوحة النتيجة أعلاه.';
const SEE_TIMELINE = 'ألوان النموذج على شريط الزمن في لوحة النتيجة.';
const SEE_QUANTITIES = 'الكتل المطلوب وزنها في تبويب «الكميات».';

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

const name = reagentShort;
const vol = (ctx: Ctx, id: ReagentId) => fmtParam(amountOf(ctx, id).volume, stepOf(ctx.exp, id).volume);
const conc = (ctx: Ctx, id: ReagentId) =>
  fmtParam(amountOf(ctx, id).concentration, stepOf(ctx.exp, id).concentration);
/** "25 mL من محلول NaBH₄ (2 mM)" */
const solution = (ctx: Ctx, id: ReagentId) => `${vol(ctx, id)} من محلول ${name(id)} (${conc(ctx, id)})`;

function additionEnd(ctx: Ctx, metalAr: string): string[] {
  const p = ctx.preview;
  if (!p) return [PENDING];
  const a = p.additionEnd;
  if (!a) return [];
  return [`عند نهاية الإضافة (${fmtMin(a.t)}) اختُزل ${fmtPercent(a.X)} من أيونات ${metalAr}.`];
}

function vials(ctx: Ctx): Vial[] | undefined {
  return ctx.preview?.aliquots.map((s) => ({ t: s.t, hex: s.vialHex, lambdaMax: s.lambdaMax }));
}

function addStep(ctx: Ctx, id: ReagentId, how: string): Pick<ProtocolStep, 'title' | 'chips' | 'detail'> {
  const t = amountOf(ctx, id).additionTime;
  if (t > 0) {
    return {
      title: `أضف ${name(id)} ${how}`,
      chips: [vol(ctx, id), fmtMin(t)],
      detail: `أضف ${solution(ctx, id)} ${how} على مدى ${fmtMin(t)}.`,
    };
  }
  return {
    title: `أضف ${name(id)} دفعةً واحدة`,
    chips: [vol(ctx, id)],
    detail: `أضف ${solution(ctx, id)} دفعةً واحدة.`,
  };
}

function silver(ctx: Ctx): ProtocolStep[] {
  const { exp, design } = ctx;
  const { drops, sampleVolume, diluentVolume } = exp.dilution;
  const sample = drops ? `${formatNumber(drops.count.value, 0)} قطرات` : fmtMl(sampleVolume.value);
  return [
    {
      title: 'حضّر المحاليل الأم، وNaBH₄ طازجاً',
      chips: [fmtMl(design.stockVolumeL)],
      detail: `حجم كل محلول أم ${fmtMl(design.stockVolumeL)}. يُحضَّر محلول NaBH₄ قبل الاستعمال مباشرة. ${SEE_QUANTITIES}`,
      expected: [],
    },
    {
      title: 'اخلط AgNO₃ مع MSA في دورق مع التحريك',
      chips: [vol(ctx, 'AgNO3'), vol(ctx, 'MSA')],
      detail: `اخلط ${solution(ctx, 'AgNO3')} مع ${solution(ctx, 'MSA')} في دورق فيه قضيب تحريك مغناطيسي، وشغّل التحريك.`,
      expected: [],
    },
    {
      ...addStep(ctx, 'NaBH4', 'ببطء، قطرةً قطرة'),
      caution: 'الإضافة السريعة ترفع pH فجأة وتُرسّب المعدن.',
      expected: additionEnd(ctx, 'الفضة'),
    },
    {
      title: 'راقب تغيّر اللون',
      chips: [],
      detail: `بحسب الورقة: شفاف ← أصفر فاتح ← أصفر داكن ← بني ← أسود. ${SEE_TIMELINE}`,
      expected: [],
    },
    {
      title: `خذ عيّنة كل ${fmtMin(exp.aliquotInterval.value)} وخفّفها`,
      chips: [fmtMin(exp.duration.value), fmtMl(diluentVolume.value)],
      detail: `خذ عيّنة كل ${fmtMin(exp.aliquotInterval.value)} مدة ${fmtMin(exp.duration.value)}، وخفّف ${sample} منها في ${fmtMl(diluentVolume.value)} ماء.`,
      expected: ctx.preview ? [] : [PENDING],
      vials: vials(ctx),
    },
    {
      title: 'قِس طيف UV-Vis لكل عيّنة',
      chips: [],
      detail: SEE_PANEL,
      expected: [],
    },
  ];
}

function gold(ctx: Ctx): ProtocolStep[] {
  const { exp, design, preview } = ctx;
  const T = fmtParam(design.temperatureK, exp.temperature);
  const boiling = design.temperatureK >= exp.temperature.max - 0.5;
  const { sampleVolume, diluentVolume } = exp.dilution;
  const at = (minutes: number) => preview?.aliquots.find((a) => Math.abs(a.t - minutes * 60) < 1);
  const at10 = at(10);
  const at15 = at(15);
  return [
    {
      title: boiling ? 'سخّن HAuCl₄ حتى الغليان مع التحريك' : 'سخّن HAuCl₄ مع التحريك',
      chips: [vol(ctx, 'HAuCl4'), T],
      detail: `سخّن ${solution(ctx, 'HAuCl4')} حتى ${boiling ? `الغليان (${T})` : T} مع التحريك. ${SEE_QUANTITIES}`,
      expected: [],
    },
    {
      ...addStep(ctx, 'citrate', 'تدريجياً'),
      expected: [],
    },
    {
      title: 'راقب تغيّر اللون',
      chips: [],
      detail: `أصفر باهت ← شبه عديم اللون ← رمادي/بنفسجي ← أحمر خمري. ${SEE_TIMELINE}`,
      expected: [],
    },
    {
      title: 'استمر في الغليان 10–15 min، ثم برّد',
      chips: [],
      expected:
        at10 && at15
          ? [`نسبة الاختزال: ${fmtPercent(at10.X)} عند 10 min، و${fmtPercent(at15.X)} عند 15 min.`]
          : [PENDING],
    },
    {
      title: 'خذ عيّنات وخفّفها، ثم قِس UV-Vis',
      chips: [fmtMl(sampleVolume.value), fmtMl(diluentVolume.value)],
      detail: `خفّف ${fmtMl(sampleVolume.value)} من كل عيّنة في ${fmtMl(diluentVolume.value)} ماء. ${SEE_PANEL}`,
      expected: preview ? [] : [PENDING],
      vials: vials(ctx),
    },
  ];
}

function platinum(ctx: Ctx): ProtocolStep[] {
  return [
    {
      title: 'حضّر NaBH₄ مثلَّجاً قبل الاستعمال',
      chips: [conc(ctx, 'NaBH4')],
      detail: `يُحفظ محلول NaBH₄ (${conc(ctx, 'NaBH4')}) في حمّام ثلج. ${SEE_QUANTITIES}`,
      expected: [],
    },
    {
      title: 'اخلط H₂PtCl₆ مع السترات',
      chips: [vol(ctx, 'H2PtCl6'), vol(ctx, 'citrate')],
      detail: `اخلط ${solution(ctx, 'H2PtCl6')} مع ${solution(ctx, 'citrate')}.`,
      expected: [],
    },
    {
      ...addStep(ctx, 'NaBH4', 'قطرةً قطرة'),
      expected: additionEnd(ctx, 'البلاتين'),
    },
    {
      title: 'راقب تغيّر اللون',
      chips: [],
      detail: `أصفر فاتح ← بني، ويغمق كلما زاد التركيز. ${SEE_TIMELINE}`,
      expected: [],
    },
    {
      title: 'افحص الجسيمات بالمجهر الإلكتروني (TEM)',
      chips: [],
      detail: `لا توجد قمة بلازمون للبلاتين في المرئي، فلا يعطي UV-Vis حجم الجسيمات. ${SEE_PANEL}`,
      expected: [],
    },
  ];
}

export function buildProtocol(
  design: Design,
  stoich: Stoichiometry,
  preview: OutcomePreview | null,
): ProtocolStep[] {
  const ctx: Ctx = { exp: EXPERIMENTS[design.experimentId], design, stoich, preview };
  if (design.experimentId === 'ag-nabh4') return silver(ctx);
  if (design.experimentId === 'au-turkevich') return gold(ctx);
  return platinum(ctx);
}
