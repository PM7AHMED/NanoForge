/**
 * Shared shapes for the data files.
 *
 * Rule (CLAUDE.md #2): no invented numbers. Every value carries a `source`
 * and an `isApproximate` flag; the UI shows a badge when the flag is true.
 *
 * Rule (CLAUDE.md #4): internal units are nm (wavelength, diameter), mol/L,
 * K and s. Volumes are stored in L so that moles = concentration × volume.
 * `displayUnit` only tells the UI what to convert to.
 */

/** A value of any kind with its provenance. */
export interface Sourced<T> {
  value: T;
  source: string;
  isApproximate: boolean;
}

/** A sourced number with its unit. */
export interface Quantity extends Sourced<number> {
  unit: string;
}

/** A sourced numeric interval. `min === max` means a single nominal value. */
export interface QuantityRange {
  min: number;
  max: number;
  unit: string;
  source: string;
  isApproximate: boolean;
}

export type InternalUnit = 'mol/L' | 'L' | 'K' | 's' | 'mol';
export type DisplayUnit = 'mM' | 'M' | 'mL' | '°C' | 'min' | 's' | 'µmol';

/**
 * An adjustable experiment parameter, stored in internal units.
 * `source` and `isApproximate` describe the default value.
 * `min`, `max` and `step` are the simulator's control limits, chosen for
 * teaching; they are not literature values.
 */
export interface Param {
  default: number;
  min: number;
  max: number;
  step: number;
  unit: InternalUnit;
  displayUnit: DisplayUnit;
  source: string;
  isApproximate: boolean;
}

/**
 * A model parameter fitted in NanoForge so that the simulation reproduces a
 * reference measurement. Always approximate; `calibrationTarget` says what it
 * was fitted to (see docs/model.md).
 */
export interface CalibratedQuantity extends Quantity {
  calibrated: true;
  isApproximate: true;
  calibrationTarget: string;
}
