import { ContactShadows, Environment } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { flaskShape } from '../flaskGeometry';
import type { ReactorSetup } from '../reactorSetup';
import { toolInfo } from '../tools';
import { Burette, Clamp, Pipette, Stand, VialRack } from './Apparatus';
import { Bench, HotPlate } from './Bench';
import { CameraRig } from './CameraRig';
import { Flask } from './Flask';
import { HoverTool } from './Hover';
import { cameraPose, CLAMP_HEIGHT, FLASK_XZ, flaskTop, type CameraCommand, HOTPLATE, M_TO_SCENE, PLATE_TOP, RACK, SCENE_COLORS } from './layout';
import { Steam } from './Steam';

/** Renders nothing if a child throws (the environment map is optional lighting). */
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
 * With frameloop="demand" nothing redraws when a suspended part (fonts, the
 * environment map) finishes loading; this asks for a frame when it mounts.
 */
function DrawOnMount() {
  const invalidate = useThree((st) => st.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate]);
  return null;
}

export interface ReactorSceneProps {
  setup: ReactorSetup;
  /** Liquid in the flask, L. */
  volumeL: number;
  liquidHex: string;
  liquidOpacity: number;
  /** Animations run (stir bar, vortex, steam) only while the run is playing. */
  running: boolean;
  camera: CameraCommand | null;
  /** WebGL context lost: the page switches to the 2D view. */
  onContextLost: () => void;
}

function Scene({ setup, volumeL, liquidHex, liquidOpacity, running, camera }: Omit<ReactorSceneProps, 'onContextLost'>) {
  const [fx, fz] = FLASK_XZ;
  const height = flaskTop(setup.flask);
  const shape = useMemo(() => flaskShape(setup.flask), [setup.flask]);
  const tipY = PLATE_TOP + height + 1.6;
  const tool = setup.tool;
  const clampY = tipY + CLAMP_HEIGHT[tool];

  return (
    <>
      <color attach="background" args={[SCENE_COLORS.background]} />
      <fog attach="fog" args={[SCENE_COLORS.background, 110, 220]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[20, 45, 30]} intensity={1.6} />
      <directionalLight position={[-30, 25, -10]} intensity={0.5} color="#9cc4ff" />
      <Optional>
        <Suspense fallback={null}>
          <Environment preset="studio" environmentIntensity={0.35} />
          <DrawOnMount />
        </Suspense>
      </Optional>

      <Bench />
      <ContactShadows position={[0, 0.01, -2]} scale={90} far={40} blur={2.4} opacity={0.55} resolution={512} />

      <HoverTool info={toolInfo('hotplate', setup)} anchor={[0, HOTPLATE.height * 0.62, HOTPLATE.depth / 2 + 3]}>
        <HotPlate temperatureK={setup.temperatureK} rpm={setup.stirRpm} heat={setup.heat} />
      </HoverTool>

      <group position={[fx, PLATE_TOP, fz]}>
        <HoverTool info={toolInfo('flask', setup)} anchor={[0, height + 3, 0]}>
          <Flask
            spec={setup.flask}
            volumeL={volumeL}
            liquidHex={liquidHex}
            liquidOpacity={liquidOpacity}
            stirring={running}
          />
        </HoverTool>
        {setup.boiling && running ? (
          <group position={[0, height, 0]}>
            <Steam mouthRadius={shape.neckRadius * M_TO_SCENE} />
          </group>
        ) : null}
      </group>

      <Stand />
      <group position={[fx, tipY, fz]}>
        <HoverTool info={toolInfo(tool, setup)} anchor={[3, CLAMP_HEIGHT[tool] * 0.6, 0]}>
          {tool === 'burette' ? <Burette /> : <Pipette />}
        </HoverTool>
      </group>
      <Clamp to={[fx, clampY, fz]} />

      <HoverTool info={toolInfo('rack', setup)} anchor={[RACK.x, 10, RACK.z]}>
        <VialRack count={setup.vialCount} />
      </HoverTool>

      <CameraRig command={camera} flaskHeight={height} plateTop={PLATE_TOP} />
      <DrawOnMount />
    </>
  );
}

/** The reactor's WebGL canvas. Default export so the page can load three.js lazily. */
export default function ReactorCanvas({ onContextLost, ...props }: ReactorSceneProps) {
  const initial = cameraPose('overview', flaskTop(props.setup.flask), PLATE_TOP);
  return (
    <Canvas
      className="!absolute inset-0"
      dpr={[1, 1.5]}
      frameloop={props.running ? 'always' : 'demand'}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: initial.position, fov: 35, near: 0.5, far: 400 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          onContextLost();
        });
      }}
    >
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </Canvas>
  );
}
