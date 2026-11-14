import { useMemo, type ReactNode } from 'react';
import { formatNumber, toDisplay } from '../../lib/units';
import { useSimClock } from '../../store/simClock';
import { flaskShape, heightForVolume, innerProfile, radiusAt } from './flaskGeometry';
import { LIQUID_OPACITY, type ReactorSetup } from './reactorSetup';
import { addedShare, beamRemaining, beamVisibility, frameAt, temperatureAt, type Addition, type LiveFrame } from './runModel';
import type { RackVial } from './scene/Apparatus';
import { CLAMP_HEIGHT, HOTPLATE, M_TO_SCENE, PLATE_TOP, RACK, SCENE_COLORS, STAND } from './scene/layout';

const S = M_TO_SCENE;
/** SVG y grows downwards; scene y grows upwards. */
const Y = (y: number) => -y;

interface Fallback2DProps {
  setup: ReactorSetup;
  frames: LiveFrame[];
  addition: Addition;
  rackSlots: number;
  vials: RackVial[];
  selectedVial: string | null;
  onSelectVial: (id: string | null) => void;
  vialMenu: ReactNode;
  laser: boolean;
  reasonAr?: string;
}

/**
 * Front view of the bench as an SVG drawing, for devices without WebGL2.
 * Same geometry as the 3D scene; it follows the run's clock (colour, volume,
 * temperature, sediment, laser beam, vials).
 */
export function Fallback2D({
  setup,
  frames,
  addition,
  rackSlots,
  vials,
  selectedVial,
  onSelectVial,
  vialMenu,
  laser,
  reasonAr,
}: Fallback2DProps) {
  const t = useSimClock((st) => st.simTime);
  const f = t >= 0 ? frameAt(frames, t) : null;
  const added = addedShare(addition, t);
  const volumeL = setup.initialVolumeL + addition.volumeL * added;
  const liquidHex = f?.flaskHex ?? '#eef3f6';
  const liquidOpacity = f?.opacity ?? LIQUID_OPACITY.floor;
  const tempK = temperatureAt(setup, t);
  const shape = useMemo(() => flaskShape(setup.flask), [setup.flask]);
  const base = PLATE_TOP + shape.wall * S;
  const h = heightForVolume(shape, volumeL);
  const top = shape.innerHeight;

  const { outline, liquid } = useMemo(() => {
    const inner = innerProfile(shape, top, 8);
    const w = shape.wall;
    const right = inner.map(([r, y]) => [(r + w) * S, Y(base + y * S)] as const);
    const left = [...right].reverse().map(([x, y]) => [-x, y] as const);
    const outlinePath = `M ${[...left, ...right].map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ')}`;
    const wet = innerProfile(shape, h, 8).map(([r, y]) => [r * S, Y(base + y * S)] as const);
    const wetLeft = [...wet].reverse().map(([x, y]) => [-x, y] as const);
    const liquidPath = h > 0 ? `M ${[...wetLeft, ...wet].map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ')} Z` : '';
    return { outline: outlinePath, liquid: liquidPath };
  }, [shape, h, top, base]);

  const flaskTopY = PLATE_TOP + setup.flask.height.value * S;
  const tipY = flaskTopY + 1.6;
  const clampY = tipY + CLAMP_HEIGHT[setup.tool];
  // Framed on the flask; the tall burette and the stand rod run off the top.
  const viewTop = flaskTopY + 26;
  const stroke = 'rgb(var(--nf-ink) / 0.55)';
  const thin = 0.22;
  const n = Math.max(1, rackSlots);
  const pitch = (RACK.width - 2) / n;
  // Laser beam across the liquid, low in the flask; brightness from N·C_sca, fading with depth.
  const beamYm = Math.min(h * 0.8, Math.max(shape.heelRadius, h * 0.4));
  const beamR = radiusAt(shape, beamYm) * S;
  const beamVis = f ? beamVisibility(f.scattering.mu) : 0;
  const beamA = f?.scattering.absorbancePerCm ?? 0;
  const settled = f && f.state.status === 'precipitated' ? f.state.settledFraction : 0;

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center pb-24 pt-8 md:pe-[270px] md:ps-[310px] xl:pe-[300px] xl:ps-[340px]">
      <svg
        viewBox={`-24 ${Y(viewTop)} 54 ${viewTop + 4}`}
        preserveAspectRatio="xMidYMax meet"
        className="h-full max-h-full w-full"
        role="img"
        aria-label={`رسم المفاعل: دورق سعة ${formatNumber(toDisplay(setup.flask.capacity.value, 'mL'), 0)} mL فيه ${formatNumber(toDisplay(volumeL, 'mL'), 0)} mL من المحلول`}
      >
        <defs>
          <linearGradient id="nf-glow" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor={SCENE_COLORS.glow} stopOpacity={0.9 * setup.heat} />
            <stop offset="1" stopColor={SCENE_COLORS.glow} stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Bench */}
        <rect x={-30} y={0} width={70} height={4} fill={SCENE_COLORS.bench} />

        {/* Stand and clamp */}
        <rect x={STAND.x - STAND.base.width / 2} y={-1} width={STAND.base.width} height={1} fill="#2b3443" />
        <rect x={STAND.x - STAND.rodRadius} y={Y(STAND.rodHeight)} width={STAND.rodRadius * 2} height={STAND.rodHeight} fill={SCENE_COLORS.steel} />
        <rect x={STAND.x} y={Y(clampY) - 0.3} width={-STAND.x} height={0.6} fill={SCENE_COLORS.steel} />
        <rect x={-1} y={Y(clampY) - 0.55} width={2} height={1.1} fill="#c9472f" />

        {/* Hot plate */}
        <rect x={-HOTPLATE.width / 2} y={Y(HOTPLATE.feet + HOTPLATE.height)} width={HOTPLATE.width} height={HOTPLATE.height} rx={0.8} fill={SCENE_COLORS.hotplateBody} />
        {[-1, 1].map((sx) => (
          <rect key={sx} x={sx * (HOTPLATE.width / 2 - 2) - 1} y={Y(HOTPLATE.feet)} width={2} height={HOTPLATE.feet} fill={SCENE_COLORS.rubber} />
        ))}
        <rect x={-HOTPLATE.plate.size / 2} y={Y(PLATE_TOP)} width={HOTPLATE.plate.size} height={HOTPLATE.plate.thickness} fill={SCENE_COLORS.plate} />
        {setup.heat > 0 ? (
          <>
            <rect x={-HOTPLATE.plate.size / 2} y={Y(PLATE_TOP)} width={HOTPLATE.plate.size} height={HOTPLATE.plate.thickness} fill={SCENE_COLORS.glow} opacity={setup.heat * 0.85} />
            <rect x={-HOTPLATE.plate.size / 2} y={Y(PLATE_TOP + 5)} width={HOTPLATE.plate.size} height={5} fill="url(#nf-glow)" />
          </>
        ) : null}
        <rect x={-5.5} y={Y((HOTPLATE.feet + HOTPLATE.height * 0.62) + 1.3)} width={11} height={2.6} rx={0.3} fill={SCENE_COLORS.display} />
        <text x={-2.7} y={Y((HOTPLATE.feet + HOTPLATE.height * 0.62)) + 0.3} fontSize={0.85} fill={SCENE_COLORS.tempLed} textAnchor="middle" className="nf-num" direction="ltr">
          {`${formatNumber(toDisplay(tempK, '°C'), 1, 1)} °C`}
        </text>
        <text x={2.9} y={Y((HOTPLATE.feet + HOTPLATE.height * 0.62)) + 0.3} fontSize={0.85} fill={SCENE_COLORS.rpmLed} textAnchor="middle" className="nf-num" direction="ltr">
          {`${formatNumber(setup.stirRpm, 0)} rpm`}
        </text>
        {[-4.6, 4.6].map((x) => (
          <circle key={x} cx={x} cy={Y(HOTPLATE.feet + HOTPLATE.height * 0.28)} r={1.1} fill="#2a3240" />
        ))}

        {/* Flask: liquid, stir bar, glass, graduations */}
        {liquid ? <path d={liquid} fill={liquidHex} fillOpacity={liquidOpacity} /> : null}
        {settled > 0 ? (
          <rect
            x={-(shape.bodyRadius - shape.heelRadius * 0.4) * S}
            y={Y(base + Math.max(0.05, 0.6 * settled))}
            width={2 * (shape.bodyRadius - shape.heelRadius * 0.4) * S}
            height={Math.max(0.05, 0.6 * settled)}
            fill={SCENE_COLORS.sediment[setup.metal]}
          />
        ) : null}
        {laser && h > 0
          ? Array.from({ length: 12 }, (_, i) => {
              const seg = (2 * beamR) / 12;
              const x0 = beamR - (i + 1) * seg;
              const o = beamVis * beamRemaining(beamA, (i + 0.5) * seg);
              return <rect key={i} x={x0} y={Y(base + beamYm * S) - 0.12} width={seg} height={0.24} fill={SCENE_COLORS.laser} fillOpacity={o} />;
            })
          : null}
        {(() => {
          const len = (shape.bodyRadius - shape.heelRadius) * 2 * S * 0.62;
          const r = Math.max(0.22, len * 0.14);
          return <rect x={-len / 2} y={Y(base + 2 * r)} width={len} height={2 * r} rx={r} fill={SCENE_COLORS.ptfe} />;
        })()}
        <path d={outline} fill="rgb(255 255 255 / 0.05)" stroke={stroke} strokeWidth={thin} strokeLinejoin="round" />
        {setup.flask.graduations.value.map((v, i, all) => {
          const y = base + heightForVolume(shape, v) * S;
          const r = radiusAt(shape, heightForVolume(shape, v)) * S;
          return (
            <g key={v}>
              <line x1={r * 0.35} x2={r * 0.75} y1={Y(y)} y2={Y(y)} stroke="#fff" strokeOpacity={0.8} strokeWidth={0.12} />
              <text x={r * 0.35 - 0.3} y={Y(y) + 0.25} fontSize={0.7} fill="#fff" fillOpacity={0.8} textAnchor="end" className="nf-num" direction="ltr">
                {`${formatNumber(toDisplay(v, 'mL'), 0)}${i === all.length - 1 ? ' mL' : ''}`}
              </text>
            </g>
          );
        })}

        {/* Steam while boiling */}
        {setup.boiling && t >= 0 ? (
          <g fill="#fff" fillOpacity={0.12}>
            <circle cx={-0.6} cy={Y(flaskTopY + 2)} r={1.4} />
            <circle cx={0.9} cy={Y(flaskTopY + 4.5)} r={2} />
            <circle cx={-0.8} cy={Y(flaskTopY + 7.5)} r={2.6} />
          </g>
        ) : null}

        {/* Addition tool */}
        {setup.tool === 'burette' ? (
          <g>
            <path d={`M -0.08 ${Y(tipY)} L 0.08 ${Y(tipY)} L 0.28 ${Y(tipY + 3)} L -0.28 ${Y(tipY + 3)} Z`} fill="rgb(255 255 255 / 0.08)" stroke={stroke} strokeWidth={thin} />
            <rect x={-1.3} y={Y(tipY + 3.7)} width={2.6} height={0.6} rx={0.3} fill={SCENE_COLORS.ptfe} />
            <rect x={-0.62} y={Y(tipY + 4.2 + 46)} width={1.24} height={46} fill="rgb(255 255 255 / 0.05)" stroke={stroke} strokeWidth={thin} />
            {(() => {
              const col = Math.max(0.5, 46 * 0.88 - toDisplay(addition.volumeL * added, 'mL'));
              return <rect x={-0.5} y={Y(tipY + 4.2 + col)} width={1} height={col} fill="#cfe3ff" fillOpacity={0.25} />;
            })()}
          </g>
        ) : (
          <g>
            <path d={`M -0.07 ${Y(tipY)} L 0.07 ${Y(tipY)} L 0.42 ${Y(tipY + 4)} L -0.42 ${Y(tipY + 4)} Z`} fill="rgb(255 255 255 / 0.08)" stroke={stroke} strokeWidth={thin} />
            <rect x={-0.42} y={Y(tipY + 34)} width={0.84} height={30} fill="rgb(255 255 255 / 0.05)" stroke={stroke} strokeWidth={thin} />
            {added > 0 ? null : <rect x={-0.32} y={Y(tipY + 14)} width={0.64} height={10} fill="#cfe3ff" fillOpacity={0.25} />}
            <rect x={-0.55} y={Y(tipY + 36.4)} width={1.1} height={2.4} fill={SCENE_COLORS.bulb} />
            <circle cx={0} cy={Y(tipY + 38.2)} r={2.1} fill={SCENE_COLORS.bulb} />
          </g>
        )}

        {/* Vial rack, turned front to back: seen end-on, its row of vials recedes (back ones drawn higher). */}
        <g>
          {Array.from({ length: n }, (_, k) => {
            const i = n - 1 - k;
            const r = Math.min(0.95, pitch * 0.38);
            const lift = i * 0.35;
            const vial = vials[i];
            const active = vial !== undefined && vial.id === selectedVial;
            return (
              <g
                key={i}
                onClick={vial ? () => onSelectVial(active ? null : vial.id) : undefined}
                className={vial ? 'cursor-pointer' : undefined}
              >
                {vial ? <rect x={RACK.x - r * 0.86} y={Y(RACK.height + 3.4 + lift)} width={1.72 * r} height={3.3} fill={vial.hex} /> : null}
                <rect x={RACK.x - r} y={Y(RACK.height + 4 + lift)} width={2 * r} height={5.2} fill="rgb(255 255 255 / 0.06)" stroke={stroke} strokeWidth={0.15} />
                <rect x={RACK.x - r * 1.05} y={Y(RACK.height + 4.4 + lift)} width={2.1 * r} height={0.9} fill={active ? '#5b8def' : '#2f3a4a'} />
                {vial ? <title>{vial.label}</title> : null}
              </g>
            );
          })}
          <rect x={RACK.x - RACK.depth / 2} y={Y(RACK.height)} width={RACK.depth} height={RACK.height} rx={0.3} fill="#e7eaee" />
        </g>
      </svg>
      {reasonAr ? <p className="absolute inset-x-0 top-2 mx-auto max-w-[65ch] text-center text-xs text-ink-muted">{reasonAr}</p> : null}
      {/* Vial times as a strip under the drawing (the rack is seen end-on), and the open vial's menu. */}
      {vials.length > 0 ? (
        <div dir="ltr" className="pointer-events-auto absolute bottom-24 left-1/2 flex max-w-full -translate-x-1/2 flex-wrap justify-center gap-1 px-2">
          {vials.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelectVial(v.id === selectedVial ? null : v.id)}
              className="nf-num flex min-h-8 items-center gap-1 rounded-control border border-line bg-bg/80 px-2 text-xs text-ink"
              aria-pressed={v.id === selectedVial}
            >
              <span className="h-3 w-3 rounded-sm border border-white/20" style={{ backgroundColor: v.hex }} aria-hidden="true" />
              {v.label}
            </button>
          ))}
        </div>
      ) : null}
      {vialMenu ? <div className="absolute bottom-36 left-1/2 -translate-x-1/2">{vialMenu}</div> : null}
    </div>
  );
}
