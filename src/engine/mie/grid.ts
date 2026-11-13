/** Simulation wavelength grid: 200–900 nm in 1 nm steps (701 points). */
export const WL_MIN_NM = 200;
export const WL_MAX_NM = 900;
export const WL_STEP_NM = 1;

export const WAVELENGTHS_NM: readonly number[] = Array.from(
  { length: (WL_MAX_NM - WL_MIN_NM) / WL_STEP_NM + 1 },
  (_, i) => WL_MIN_NM + i * WL_STEP_NM,
);
