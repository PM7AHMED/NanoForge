import { ERLENMEYERS, FLASK_FILL, type ErlenmeyerSpec } from '../../data/apparatus';

/** The reaction flask chosen for a run's final volume. */
export interface FlaskChoice {
  spec: ErlenmeyerSpec;
  /** Final volume ÷ nominal capacity. */
  fill: number;
  /** True when even the largest flask is filled past FLASK_FILL.maxFill. */
  overFull: boolean;
}

/**
 * The smallest standard Erlenmeyer (50 – 1000 mL) that keeps `volumeL` at or
 * below FLASK_FILL.maxFill of its capacity; the largest one if none does.
 */
export function reactionFlask(volumeL: number): FlaskChoice {
  const v = Number.isFinite(volumeL) && volumeL > 0 ? volumeL : 0;
  const max = FLASK_FILL.maxFill.value;
  const fit = ERLENMEYERS.find((f) => v <= f.capacity.value * max + 1e-12);
  const spec = fit ?? (ERLENMEYERS[ERLENMEYERS.length - 1] as ErlenmeyerSpec);
  return { spec, fill: v / spec.capacity.value, overFull: !fit };
}
