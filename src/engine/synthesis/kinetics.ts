import { CONSTANTS } from '../../data/constants';
import { AU_MODEL, COLLOID_STABILITY } from '../../data/synthesis';

/** Share of a solution added by time t (linear dropwise addition; 0 s = one shot). */
export function fractionAdded(t: number, additionTime: number): number {
  if (t < 0) return 0;
  if (!(additionTime > 0)) return 1;
  return Math.min(1, t / additionTime);
}

/**
 * Reduced fraction X(t) = min(1 − exp(−t/τ), cap(t)), where cap(t) is the
 * share of the metal the reductant added so far can reduce. Both terms only
 * grow with t, so X never decreases.
 */
export function reducedFraction(t: number, tau: number, cap: number): number {
  if (t <= 0) return 0;
  return Math.min(1 - Math.exp(-t / tau), cap);
}

/** d(t) = d_final·X^(1/3): fixed particle count after the nucleation burst, volume ∝ X. */
export function medianDiameter(dFinal: number, X: number): number {
  return X > 0 ? dFinal * Math.cbrt(X) : 0;
}

/** Relaxation toward a final value: v(t) = v_final + (v_0 − v_final)·exp(−t/τ). */
export function relax(v0: number, vFinal: number, t: number, tau: number): number {
  return vFinal + (v0 - vFinal) * Math.exp(-Math.max(0, t) / tau);
}

/** Arrhenius scaling of a time constant: τ(T) = τ_ref·exp[(Ea/R)(1/T − 1/T_ref)]. */
export function arrheniusTau(tauRef: number, tRef: number, ea: number, temperatureK: number): number {
  return tauRef * Math.exp((ea / CONSTANTS.gasConstant.value) * (1 / temperatureK - 1 / tRef));
}

/** τ of the Au citrate reduction at temperature T, s. */
export function auTau(temperatureK: number): number {
  const { tauRef, temperatureRef, activationEnergy } = AU_MODEL;
  return arrheniusTau(tauRef.value, temperatureRef.value, activationEnergy.value, temperatureK);
}

/**
 * Strength (0–1) of the transient purple stage in the Turkevich synthesis:
 * rises from `start` over `rise`, holds until `end`, then fades
 * exponentially. All times are stretched by `timeScale` = τ(T)/τ_ref.
 */
export function auTransientEnvelope(t: number, timeScale: number): number {
  const { start, end, rise, fade } = AU_MODEL.transient;
  const t0 = start.value * timeScale;
  const t1 = end.value * timeScale;
  const tr = rise.value * timeScale;
  if (t <= t0) return 0;
  if (t <= t1) {
    const u = Math.min(1, (t - t0) / tr);
    return u * u * (3 - 2 * u); // smoothstep
  }
  return Math.exp(-(t - t1) / (fade.value * timeScale));
}

/** Share of the metal that excess NaCl drives into aggregates: 1 − exp(−(c − c_th)/c_scale). */
export function naclAggregationTarget(naclMolPerL: number): number {
  const { naclThreshold, naclScale } = COLLOID_STABILITY;
  const excess = naclMolPerL - naclThreshold.value;
  return excess > 0 ? 1 - Math.exp(-excess / naclScale.value) : 0;
}
