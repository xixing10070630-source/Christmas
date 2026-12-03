import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import React, { MutableRefObject, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  ColorThemePreset,
  HandTrackingSnapshot,
  PerformanceStats,
  PolaroidItem,
  TreeMode,
} from '../../types/tree';
import { detectSoftwareWebGL } from '../../utils/treeMath';
import { BackgroundReindeer } from './BackgroundReindeer';
import { FoliageSystem } from './FoliageSystem';
import { OrnamentsSystem } from './OrnamentsSystem';
import { PolaroidOrnaments } from './PolaroidOrnaments';
import { PurpleSpiralGarland } from './PurpleSpiralGarland';
import { StarlightGalaxy } from './StarlightGalaxy';
import { TreeTopperAndPedestal } from './TreeTopperAndPedestal';

interface SceneCanvasProps {
  mode: TreeMode;
  colorTheme: ColorThemePreset;
  giftBurstTrigger: number;
  polaroids: PolaroidItem[];
  selectedPolaroidId: number | null;
  onSelectPolaroid: (id: number) => void;
  handTrackingRef: MutableRefObject<HandTrackingSnapshot>;
  resetCameraSignal: number;
  onStatsUpdate: (stats: PerformanceStats) => void;
}

function ProceduralLobbyEnvironment() {
  return (
    <Environment resolution={256} environmentIntensity={0.85}>
      <group>
        <Lightformer
          form="ring"
          intensity={2.8}
          color="#ffe8a3"
          scale={[10, 10, 1]}
          position={[0, 10, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={2.0}
          color="#ffd166"
          scale={[4, 4, 1]}
          position={[0, 11, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.0}
          color="#fff1cc"
          scale={[5, 11, 1]}
          position={[-10, 3, 6]}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.0}
          color="#f5d061"
          scale={[5, 11, 1]}
          position={[10, 3, 6]}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="ring"
          intensity={2.0}
          color="#c084fc"
          scale={[7, 7, 1]}
          position={[-9, 4, -7]}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="ring"
          intensity={1.8}
          color="#a855f7"
          scale={[7, 7, 1]}
          position={[9, 4, -7]}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#fde68a"
          scale={[12, 3, 1]}
          position={[0, 7, -10]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#3b0764"
          scale={[22, 22, 1]}
          position={[0, -8, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>
    </Environment>
  );
}

const TARGET_CENTER = new THREE.Vector3(0, 1.2, 0);
const BASE_AZIMUTH = 0;
const BASE_POLAR = Math.acos((4 - 1.2) / Math.hypot(0, 4 - 1.2, 20));
const BASE_RADIUS = Math.hypot(0, 4 - 1.2, 20);

interface CameraControllerProps {
  handTrackingRef: MutableRefObject<HandTrackingSnapshot>;
  resetCameraSignal: number;
  isSoftwareGl: boolean;
}

function CameraController({
  handTrackingRef,
  resetCameraSignal,
  isSoftwareGl,
}: CameraControllerProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const isUserDraggingRef = useRef(false);
  const smoothedHandRef = useRef({ x: 0, y: 0 });
  const prevAppliedOffsetRef = useRef({ azimuth: 0, polar: 0 });
  const resetAnimRef = useRef(false);
  const lastResetSignalRef = useRef(resetCameraSignal);

  const sphericalScratch = useMemo(() => new THREE.Spherical(), []);
  const offsetVecScratch = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (resetCameraSignal !== lastResetSignalRef.current) {
      lastResetSignalRef.current = resetCameraSignal;
      resetAnimRef.current = true;
    }
  }, [resetCameraSignal]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(delta, 0.05);

    if (resetAnimRef.current && !isUserDraggingRef.current) {
      offsetVecScratch.copy(camera.position).sub(TARGET_CENTER);
      sphericalScratch.setFromVector3(offsetVecScratch);

      sphericalScratch.radius = THREE.MathUtils.damp(sphericalScratch.radius, BASE_RADIUS, 6, dt);
      sphericalScratch.phi = THREE.MathUtils.damp(sphericalScratch.phi, BASE_POLAR, 6, dt);
      sphericalScratch.theta = THREE.MathUtils.damp(sphericalScratch.theta, BASE_AZIMUTH, 6, dt);

      offsetVecScratch.setFromSpherical(sphericalScratch);
      camera.position.copy(TARGET_CENTER).add(offsetVecScratch);
      controls.target.lerp(TARGET_CENTER, 1 - Math.exp(-6 * dt));

      if (
        Math.abs(sphericalScratch.radius - BASE_RADIUS) < 0.05 &&
        Math.abs(sphericalScratch.phi - BASE_POLAR) < 0.005 &&
        Math.abs(sphericalScratch.theta - BASE_AZIMUTH) < 0.005
      ) {
        resetAnimRef.current = false;
      }
      controls.update();
      return;
    }

    const hand = handTrackingRef.current;
    const isPointing = hand.gesture === 'POINT' || hand.fingerSpinDir !== 0;
    const targetHandX = hand.active && hand.handDetected && !isPointing ? hand.offsetX : 0;
    const targetHandY = hand.active && hand.handDetected && !isPointing ? hand.offsetY : 0;

    smoothedHandRef.current.x = THREE.MathUtils.damp(smoothedHandRef.current.x, targetHandX, 5.5, dt);
    smoothedHandRef.current.y = THREE.MathUtils.damp(smoothedHandRef.current.y, targetHandY, 5.5, dt);

    const desiredAzimuth = -smoothedHandRef.current.x * 1.15;
    const desiredPolar = smoothedHandRef.current.y * 0.42;

    const deltaAzimuth = desiredAzimuth - prevAppliedOffsetRef.current.azimuth;
    const deltaPolar = desiredPolar - prevAppliedOffsetRef.current.polar;

    prevAppliedOffsetRef.current.azimuth = desiredAzimuth;
    prevAppliedOffsetRef.current.polar = desiredPolar;

    if (
      !isUserDraggingRef.current &&
      (Math.abs(deltaAzimuth) > 0.0001 || Math.abs(deltaPolar) > 0.0001)
    ) {
      offsetVecScratch.copy(camera.position).sub(controls.target);
      sphericalScratch.setFromVector3(offsetVecScratch);
      sphericalScratch.theta += deltaAzimuth;
      sphericalScratch.phi = THREE.MathUtils.clamp(
        sphericalScratch.phi + deltaPolar,
        0.38,
        Math.PI * 0.62,
      );
      offsetVecScratch.setFromSpherical(sphericalScratch);
      camera.position.copy(controls.target).add(offsetVecScratch);
    }

    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[0, 1.2, 0]}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.05}
      enablePan={false}
      minDistance={9}
      maxDistance={44}
      minPolarAngle={0.32}
      maxPolarAngle={Math.PI * 0.64}
      onStart={() => {
        isUserDraggingRef.current = true;
        resetAnimRef.current = false;
      }}
      onEnd={() => {
        isUserDraggingRef.current = false;
      }}
    />
  );
}

function FpsMonitor({ onStatsUpdate }: { onStatsUpdate: (stats: PerformanceStats) => void }) {
  const framesRef = useRef(0);
  const elapsedRef = useRef(0);

  useFrame((_, delta) => {
    framesRef.current += 1;
    elapsedRef.current += delta;

    if (elapsedRef.current >= 0.45) {
      const fps = Math.round(framesRef.current / elapsedRef.current);
      const frameTimeMs = Number(((elapsedRef.current / framesRef.current) * 1000).toFixed(1));
      onStatsUpdate({ fps, frameTimeMs });
      framesRef.current = 0;
      elapsedRef.current = 0;
    }
  });

  return null;
}

export function SceneCanvas({
  mode,
  colorTheme,
  giftBurstTrigger,
  polaroids,
  selectedPolaroidId,
  onSelectPolaroid,
  handTrackingRef,
  resetCameraSignal,
  onStatsUpdate,
}: SceneCanvasProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  return (
    <Canvas
      className="h-full w-full"
      camera={{ position: [0, 4, 20], fov: 44, near: 0.1, far: 180 }}
      dpr={isSoftwareGl ? 1 : [1, 2]}
      shadows={!isSoftwareGl}
      gl={{
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.94,
      }}
    >
      <color attach="background" args={['#06020d']} />
      <fogExp2 attach="fog" args={['#080312', 0.014]} />

      {/* Balanced Three-Point + Atmospheric Lighting Rig (Normal, Refined Luminance) */}
      <hemisphereLight args={['#c084fc', '#16072b', 0.72]} />
      <directionalLight
        position={[11, 16, 13]}
        intensity={1.45}
        color="#ffe8b3"
        castShadow={!isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <spotLight
        position={[-14, 11, -12]}
        intensity={2.8}
        angle={0.62}
        penumbra={0.85}
        color={colorTheme.garlandA}
      />
      <pointLight position={[0, 1.5, 0]} intensity={1.8} distance={14} decay={2} color="#ffca28" />

      {/* Procedural Grand Lobby HDRI Environment */}
      <ProceduralLobbyEnvironment />

      {/* Starry Milky Way Galaxy Backdrop */}
      <StarlightGalaxy />

      {/* Core 3D Christmas Tree Systems & Animated Leaping Reindeer */}
      <group>
        <FoliageSystem mode={mode} colorTheme={colorTheme} handTrackingRef={handTrackingRef} />
        <OrnamentsSystem
          mode={mode}
          colorTheme={colorTheme}
          giftBurstTrigger={giftBurstTrigger}
        />
        <PurpleSpiralGarland mode={mode} colorTheme={colorTheme} handTrackingRef={handTrackingRef} />
        <TreeTopperAndPedestal mode={mode} colorTheme={colorTheme} />
        <PolaroidOrnaments
          polaroids={polaroids}
          mode={mode}
          selectedId={selectedPolaroidId}
          onSelect={onSelectPolaroid}
        />
        <BackgroundReindeer colorTheme={colorTheme} />
      </group>

      <CameraController
        handTrackingRef={handTrackingRef}
        resetCameraSignal={resetCameraSignal}
        isSoftwareGl={isSoftwareGl}
      />
      <FpsMonitor onStatsUpdate={onStatsUpdate} />

      {/* Refined Subtle Bloom (No Blinding Glare) */}
      {!isSoftwareGl && (
        <EffectComposer multisampling={0}>
          <Bloom
            luminanceThreshold={0.86}
            intensity={0.48}
            mipmapBlur
            radius={0.45}
          />
        </EffectComposer>
      )}
    </Canvas>
  );
}
