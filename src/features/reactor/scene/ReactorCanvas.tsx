import { AdaptiveDpr, Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Object3D } from 'three';
import { Component, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BENCH as BENCH_DATA } from '../../../data/apparatus';
import { toDisplay } from '../../../lib/units';
import { useSimClock } from '../../../store/simClock';
import { flaskShape, heightForVolume, type FlaskShape } from '../flaskGeometry';
import type { ReactorSetup } from '../reactorSetup';
import { addedShare, frameAt, temperatureAt, type Addition, type LiveFrame } from '../runModel';
import { toolInfo } from '../tools';
import { Burette, Clamp, Pipette, Stand, VialRack, type RackVial } from './Apparatus';
import { Backdrop, Bench, HotPlate } from './Bench';
import { CameraRig } from './CameraRig';
import { Flask } from './Flask';
import { liquidSurfaceRadius } from './geometry';
import { HoverTool } from './Hover';
import { ClockInvalidator, Drops, Laser, Sediment } from './Live';
import {
  CAMERA_FOV,
  CLAMP_HEIGHT,
  FLASK_XZ,
  flaskTop,
  HOTPLATE,
  M_TO_SCENE,
  PLATE_TOP,
  RACK,
  SCENE_COLORS,
  STAND,
  type CameraCommand,
  type SafeArea,
  type SetGeometry,
} from './layout';
import { QualityContext, type ReactorDevHooks, type Tier } from './quality';
import { Steam } from './Steam';

/** Renders nothing if a child throws (optional extras must never take the scene down). */
class Optional extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * With frameloop="demand" nothing redraws when a suspended part (fonts)
 * finishes loading; this asks for a frame when it mounts.
 */
function DrawOnMount() {
  const invalidate = useThree((st) => st.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate]);
  return null;
}

/** A soft pool of light on the wall behind the flask: depth, and a backlight for the solution. */
function BackgroundLight() {
  const target = useMemo(() => {
    const o = new Object3D();
    // Where the line of sight past the flask meets the cyclorama curve.
    o.position.set(-22, 6, -87);
    return o;
  }, []);
  return (
    <>
      <primitive object={target} />
      <spotLight position={[-12, 80, -20]} target={target} angle={0.3} penumbra={1} decay={0} intensity={3} color="#dfe7f5" />
    </>
  );
}

/**
 * Studio lighting built in code, no HDR file: the environment is a set of
 * softboxes (reflections and refraction in the glass), plus a warm key light
 * with soft shadows, a weak cool fill and very little ambient.
 */
function Lighting({ phone }: { phone: boolean }) {
  return (
    <>
      <ambientLight intensity={0.1} />
      <directionalLight
        color={SCENE_COLORS.key}
        position={[38, 62, 44]}
        intensity={2.6}
        castShadow
        // Phones: a smaller, harder shadow map (cheaper to render).
        shadow-mapSize={phone ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-48}
        shadow-camera-right={48}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
        shadow-camera-near={10}
        shadow-camera-far={220}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={phone ? 2 : 8}
      />
      <directionalLight color={SCENE_COLORS.fill} position={[-45, 22, 18]} intensity={0.3} />
      <BackgroundLight />
      <Environment resolution={256} environmentIntensity={0.85}>
        {/* Large soft key, upper front right */}
        <Lightformer form="rect" color={SCENE_COLORS.key} intensity={2.4} position={[42, 46, 40]} scale={[56, 38, 1]} target={[0, 15, 0]} />
        {/* Long strip on the left: the tall highlight down the glass */}
        <Lightformer form="rect" intensity={4} position={[-42, 22, 6]} scale={[7, 70, 1]} target={[0, 18, 0]} />
        {/* Rim strips behind the setup: outline the glass edges */}
        <Lightformer form="rect" intensity={6} position={[-13, 26, -46]} scale={[4, 80, 1]} target={[0, 18, 0]} />
        <Lightformer form="rect" intensity={6} position={[14, 26, -46]} scale={[4, 80, 1]} target={[0, 18, 0]} />
        {/* Faint top bounce */}
        <Lightformer form="rect" intensity={0.6} position={[0, 90, 0]} rotation-x={Math.PI / 2} scale={[120, 120, 1]} />
      </Environment>
    </>
  );
}

/** Post-processing. Both tiers tone-map (AgX), vignette and anti-alias; only the high tier adds AO and bloom. */
function Effects({ tier }: { tier: Tier }) {
  if (tier === 'high') {
    return (
      <EffectComposer multisampling={0}>
        {/* Full resolution: the half-res path uses a multi-target shim that breaks on three r187. */}
        <N8AO aoRadius={4} distanceFalloff={1.2} intensity={2.4} quality="medium" />
        <Bloom luminanceThreshold={1.1} luminanceSmoothing={0.2} intensity={0.45} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <Vignette offset={0.28} darkness={0.55} />
        <SMAA />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={0}>
      <ToneMapping mode={ToneMappingMode.AGX} />
      <Vignette offset={0.28} darkness={0.55} />
      <SMAA />
    </EffectComposer>
  );
}

/** The low tier renders the glass's transmission buffer at half resolution. */
function TransmissionScale({ tier }: { tier: Tier }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    gl.transmissionResolutionScale = tier === 'high' ? 1 : 0.5;
    invalidate();
  }, [gl, tier, invalidate]);
  return null;
}

/** Development builds: window.__nfReactor measures the frame time of the current tier and switches tiers. */
function DevHooks({ tier, setTier }: { tier: Tier; setTier: (t: Tier) => void }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hooks: ReactorDevHooks = {
      bench(frames = 90) {
        const st = get();
        const gl = st.gl.getContext();
        const px = new Uint8Array(4);
        // Each frame is read back so the GPU work is finished before the clock moves on.
        const frame = () => {
          st.advance(performance.now());
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        };
        for (let i = 0; i < 10; i++) frame();
        const t0 = performance.now();
        for (let i = 0; i < frames; i++) frame();
        const ms = (performance.now() - t0) / frames;
        const canvas = st.gl.domElement;
        return { tier, fps: 1000 / ms, msPerFrame: ms, width: canvas.width, height: canvas.height, dpr: st.viewport.dpr };
      },
      setTier,
      tier: () => tier,
      state: () => get(),
    };
    (window as unknown as { __nfReactor?: ReactorDevHooks }).__nfReactor = hooks;
  }, [get, tier, setTier]);
  return null;
}

export interface ReactorSceneProps {
  setup: ReactorSetup;
  /** Precomputed samples of the run (empty before it starts). */
  frames: LiveFrame[];
  /** The reductant: how much goes in and over how long. */
  addition: Addition;
  /** Simulated times at which a drop is drawn. */
  dropTimes: number[];
  /** Places in the vial rack and the drawn aliquots. */
  rackSlots: number;
  vials: RackVial[];
  selectedVial: string | null;
  onSelectVial: (id: string | null) => void;
  /** Menu of the selected vial. */
  vialMenu: ReactNode;
  laser: boolean;
  /** Animations run (stir bar, vortex, steam, drops) only while the run is playing. */
  running: boolean;
  camera: CameraCommand | null;
  /** Part of the canvas not covered by the floating panels or the timeline, CSS px. */
  safe: SafeArea | null;
  /** Phone layout (< 768 px): dpr 1, the low tier only, simpler shadows and no steam particles. */
  phone?: boolean;
  /** WebGL context lost: the page switches to the 2D view. */
  onContextLost: () => void;
}

/** Liquid volume is redrawn in 0.5 mL steps as the reductant goes in (fewer geometry rebuilds). */
const VOLUME_STEP_L = 0.5e-3;
const CLEAR = '#ffffff';

function Scene({
  setup,
  frames,
  addition,
  dropTimes,
  rackSlots,
  vials,
  selectedVial,
  onSelectVial,
  vialMenu,
  laser,
  running,
  camera,
  safe,
  phone = false,
}: Omit<ReactorSceneProps, 'onContextLost'>) {
  const [fx, fz] = FLASK_XZ;
  const height = flaskTop(setup.flask);
  const shape: FlaskShape = useMemo(() => flaskShape(setup.flask), [setup.flask]);
  // Clock-driven values that change the geometry or text re-render in steps only.
  const volumeL = useSimClock(
    (s) => setup.initialVolumeL + Math.round((addition.volumeL * addedShare(addition, s.simTime)) / VOLUME_STEP_L) * VOLUME_STEP_L,
  );
  const drainedMl = useSimClock((s) => Math.round(toDisplay(addition.volumeL * addedShare(addition, s.simTime), 'mL') * 2) / 2);
  // Steps of 0.5 °C, as the hot plate's display shows.
  const tempK = useSimClock((s) => Math.round(toDisplay(temperatureAt(setup, s.simTime), '°C') * 2) / 2 + 273.15);
  const boilingNow = tempK >= BENCH_DATA.waterBoiling.value - 0.5 && setup.boiling;
  const hexAt = useCallback((t: number) => frameAt(frames, t)?.flaskHex ?? CLEAR, [frames]);
  const liquidH = heightForVolume(shape, volumeL);
  const innerBase = PLATE_TOP + shape.wall * M_TO_SCENE;
  const surfaceY = innerBase + liquidH * M_TO_SCENE;
  const surfaceR = liquidSurfaceRadius(shape, liquidH);
  const outerR = (setup.flask.bodyDiameter.value / 2) * M_TO_SCENE;
  const tipY = PLATE_TOP + height + 1.6;
  const tool = setup.tool;
  const clampY = tipY + CLAMP_HEIGHT[tool];
  const geometry: SetGeometry = useMemo(
    () => ({
      fx,
      fz,
      plateTop: PLATE_TOP,
      flaskHeight: height,
      tipY,
      keyPoints: [
        // The tip with a little of the burette above it.
        [fx, tipY + 2, fz],
        [fx - outerR, PLATE_TOP + height, fz],
        [fx + outerR, PLATE_TOP + height, fz],
        // Hot plate: front corners, bottom and top.
        ...[-1, 1].flatMap((sx) => [
          [(sx * HOTPLATE.width) / 2, 0, HOTPLATE.depth / 2] as [number, number, number],
          [(sx * HOTPLATE.width) / 2, HOTPLATE.feet + HOTPLATE.height, HOTPLATE.depth / 2] as [number, number, number],
        ]),
        // Rack (turned front to back) with its vials.
        [RACK.x - RACK.depth / 2, 0, RACK.z + RACK.width / 2],
        [RACK.x + RACK.depth / 2, 0, RACK.z + RACK.width / 2],
        [RACK.x - RACK.depth / 2, RACK.height + 5.5, RACK.z - RACK.width / 2],
        // Front-left corner of the stand's base.
        [STAND.x - STAND.base.width / 2, 0, STAND.z - STAND.base.behind + STAND.base.depth],
      ],
    }),
    [fx, fz, height, tipY, outerR],
  );

  return (
    <>
      <color attach="background" args={[SCENE_COLORS.background]} />
      <fog attach="fog" args={[SCENE_COLORS.background, 170, 430]} />

      <Backdrop />
      <Bench />

      {/* Hover cards sit beside each object and grow away from the flask. */}
      <HoverTool
        info={toolInfo('hotplate', setup)}
        anchor={[-HOTPLATE.width / 2 - 0.5, HOTPLATE.feet + HOTPLATE.height * 0.6, HOTPLATE.depth / 2]}
        side="left"
      >
        <HotPlate temperatureK={tempK} rpm={setup.stirRpm} heat={setup.heat} />
      </HoverTool>

      <group position={[fx, PLATE_TOP, fz]}>
        <HoverTool info={toolInfo('flask', setup)} anchor={[outerR + 1, height * 0.45, 0]} side="right">
          <Flask spec={setup.flask} volumeL={volumeL} hexAt={hexAt} stirring={running}>
            <Sediment shape={shape} frames={frames} metal={setup.metal} />
            {laser ? <Laser shape={shape} liquidH={liquidH} frames={frames} baseY={innerBase} /> : null}
          </Flask>
        </HoverTool>
        {boilingNow && running && !phone ? (
          <group position={[0, height, 0]}>
            <Steam mouthRadius={shape.neckRadius * M_TO_SCENE} />
          </group>
        ) : null}
      </group>

      <Stand />
      <group position={[fx, tipY, fz]}>
        <HoverTool info={toolInfo(tool, setup)} anchor={[1.4, CLAMP_HEIGHT[tool] * 0.45, 0]} side="right">
          {tool === 'burette' ? <Burette drainedMl={drainedMl} /> : <Pipette empty={drainedMl > 0} />}
        </HoverTool>
      </group>
      <group position={[fx, 0, fz]}>
        <Drops times={dropTimes} tipY={tipY} surfaceY={surfaceY} surfaceR={surfaceR} frames={frames} running={running} />
      </group>
      <Clamp to={[fx, clampY, fz]} />

      <HoverTool info={toolInfo('rack', setup)} anchor={[RACK.x - RACK.depth / 2 - 0.5, 4, RACK.z]} side="left">
        <VialRack slots={rackSlots} vials={vials} selected={selectedVial} onSelect={onSelectVial} menu={vialMenu} />
      </HoverTool>

      <CameraRig command={camera} geometry={geometry} safe={safe} />
      <ClockInvalidator />
      <DrawOnMount />
    </>
  );
}

/** The reactor's WebGL canvas. Default export so the page can load three.js lazily. */
export default function ReactorCanvas({ onContextLost, ...props }: ReactorSceneProps) {
  const phone = props.phone ?? false;
  const [measuredTier, setTier] = useState<Tier>('high');
  // Phones always use the low tier (no ambient occlusion or bloom).
  const tier: Tier = phone ? 'low' : measuredTier;
  return (
    <Canvas
      className="!absolute inset-0"
      dpr={phone ? 1 : [1, 1.5]}
      performance={{ min: 0.6 }}
      frameloop={props.running ? 'always' : 'demand'}
      // Tone mapping happens in the post-processing chain (AgX), so the renderer stays linear.
      flat
      shadows="percentage"
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      // CameraRig places the camera from the safe area on mount.
      camera={{ position: [20, 30, 70], fov: CAMERA_FOV, near: 0.5, far: 1200 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          onContextLost();
        });
      }}
    >
      <QualityContext.Provider value={tier}>
        {/* Below 50 fps the scene drops to the low tier; it may climb back a few times before settling. */}
        <PerformanceMonitor
          bounds={() => [50, 58]}
          flipflops={3}
          onDecline={() => setTier('low')}
          onIncline={() => setTier('high')}
          onFallback={() => setTier('low')}
        />
        {phone ? null : <AdaptiveDpr />}
        {/* Outside the Suspense below: the environment's cube camera must not be re-run when fonts resolve. */}
        <Lighting phone={phone} />
        <Suspense fallback={null}>
          <Scene {...props} />
        </Suspense>
        <Optional>
          <Effects tier={tier} />
        </Optional>
        <TransmissionScale tier={tier} />
        <DevHooks tier={tier} setTier={setTier} />
      </QualityContext.Provider>
    </Canvas>
  );
}
