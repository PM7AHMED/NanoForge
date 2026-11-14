import { REAGENTS } from '../../data/reagents';
import { AG_MODEL, AU_MODEL, PT_MODEL } from '../../data/synthesis';

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * Ag final median diameter from the MSA/Ag ratio r (qualitative trend):
 *   d = d_ref·(r_ref / r)^p, clamped to d_min–d_max.
 * More stabiliser caps growth earlier, so particles are smaller.
 */
export function agFinalDiameter(msaToAg: number): number {
  const { dRef, ratioRef, sizeExponent, dMin, dMax } = AG_MODEL;
  if (!(msaToAg > 0)) return dMax.value;
  const d = dRef.value * (ratioRef.value / msaToAg) ** sizeExponent.value;
  return clamp(d, dMin.value, dMax.value);
}

/** Pt final median diameter from the NaBH₄/Pt ratio: d_ref at r_ref, larger at lower ratios, at most d_max. */
export function ptFinalDiameter(nabh4ToPt: number): number {
  const { dRef, ratioRef, sizeExponent, dMax } = PT_MODEL;
  if (!(nabh4ToPt > 0)) return dMax.value;
  if (nabh4ToPt >= ratioRef.value) return dRef.value;
  return Math.min(dMax.value, dRef.value * (ratioRef.value / nabh4ToPt) ** sizeExponent.value);
}

/** One anchor of the Au size law: citrate/Au molar ratio → diameter, nm. */
export interface AuAnchor {
  ratio: number;
  diameter: number;
}

/**
 * Citrate/Au molar ratio of a Frens point: V of 38.8 mM citrate into 50 mL
 * of 0.1 g/L HAuCl₄·3H₂O.
 */
export function frensRatio(citrateVolumeL: number): number {
  const { goldVolume, goldMassConcentration, citrateConcentration } = AU_MODEL.frens;
  const molAu = (goldVolume.value * goldMassConcentration.value) / REAGENTS.HAuCl4.molarMass.value;
  const molCitrate = citrateVolumeL * citrateConcentration.value;
  return molCitrate / molAu;
}

let anchors: AuAnchor[] | null = null;

/** The Frens points plus the Turkevich point, sorted by ratio (ascending). */
export function auAnchors(): AuAnchor[] {
  if (anchors) return anchors;
  const list: AuAnchor[] = AU_MODEL.frens.points.map((p) => ({
    ratio: frensRatio(p.citrateVolume.value),
    diameter: p.diameter.value,
  }));
  list.push({ ratio: AU_MODEL.turkevichPoint.ratio.value, diameter: AU_MODEL.turkevichPoint.diameter.value });
  list.sort((a, b) => a.ratio - b.ratio);
  anchors = list;
  return anchors;
}

/**
 * Au final median diameter: linear interpolation of log d against log ratio
 * between the anchors. Outside the anchor range the edge diameter is used
 * and `clamped` is true.
 */
export function auFinalDiameter(citrateToAu: number): { diameter: number; clamped: boolean } {
  const a = auAnchors();
  const first = a[0] as AuAnchor;
  const last = a[a.length - 1] as AuAnchor;
  if (!(citrateToAu > first.ratio)) return { diameter: first.diameter, clamped: citrateToAu < first.ratio };
  if (citrateToAu >= last.ratio) return { diameter: last.diameter, clamped: citrateToAu > last.ratio };
  const lr = Math.log(citrateToAu);
  for (let i = 1; i < a.length; i++) {
    const hi = a[i] as AuAnchor;
    if (citrateToAu <= hi.ratio) {
      const lo = a[i - 1] as AuAnchor;
      const f = (lr - Math.log(lo.ratio)) / (Math.log(hi.ratio) - Math.log(lo.ratio));
      return { diameter: Math.exp(Math.log(lo.diameter) + f * (Math.log(hi.diameter) - Math.log(lo.diameter))), clamped: false };
    }
  }
  return { diameter: last.diameter, clamped: false };
}

/**
 * Au σg: 1.10 at the highest anchor ratio rising to 1.35 at the lowest,
 * linear in log ratio, clamped outside the anchor range.
 */
export function auSigmaFinal(citrateToAu: number): number {
  const a = auAnchors();
  const lo = Math.log((a[0] as AuAnchor).ratio);
  const hi = Math.log((a[a.length - 1] as AuAnchor).ratio);
  const f = clamp((Math.log(Math.max(citrateToAu, 1e-12)) - lo) / (hi - lo), 0, 1);
  const { sigmaFinalLowRatio, sigmaFinalHighRatio } = AU_MODEL;
  return sigmaFinalLowRatio.value + f * (sigmaFinalHighRatio.value - sigmaFinalLowRatio.value);
}
