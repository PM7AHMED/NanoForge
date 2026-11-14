import { createContext, useContext } from 'react';

/**
 * Rendering quality tier. High: transmission glass (MeshTransmissionMaterial),
 * ambient occlusion and bloom. Low: plain physical glass, no AO or bloom.
 * PerformanceMonitor drops to low when the frame rate falls.
 */
export type Tier = 'high' | 'low';

export const QualityContext = createContext<Tier>('high');
export const useTier = () => useContext(QualityContext);

/** Exposed in development builds for measuring the frame rate of each tier. */
export interface ReactorDevHooks {
  bench: (frames?: number) => { tier: Tier; fps: number; msPerFrame: number; width: number; height: number; dpr: number };
  setTier: (tier: Tier) => void;
  tier: () => Tier;
  /** The r3f state, for inspection. */
  state: () => unknown;
}
