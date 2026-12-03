import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ColorThemePreset } from '../../types/tree';

interface BackgroundReindeerProps {
  colorTheme: ColorThemePreset;
}

interface ReindeerSpec {
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  scale: number;
  clockwise: boolean;
  leapFreq: number;
}

const REINDEER_SPECS: ReindeerSpec[] = [
  { radiusX: 11.4, radiusZ: 10.6, speed: 0.24, phase: 0.0, scale: 0.94, clockwise: false, leapFreq: 0.72 },
  { radiusX: 14.0, radiusZ: 12.8, speed: 0.2, phase: 1.5, scale: 1.02, clockwise: true, leapFreq: 0.61 },
  { radiusX: 16.4, radiusZ: 14.6, speed: 0.17, phase: 3.1, scale: 0.9, clockwise: false, leapFreq: 0.85 },
  { radiusX: 12.6, radiusZ: 15.2, speed: 0.22, phase: 4.5, scale: 0.96, clockwise: true, leapFreq: 0.68 },
  { radiusX: 18.0, radiusZ: 16.2, speed: 0.16, phase: 5.7, scale: 1.05, clockwise: false, leapFreq: 0.56 },
];

function ReindeerActor({
  spec,
  colorTheme,
}: {
  spec: ReindeerSpec;
  colorTheme: ColorThemePreset;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Mesh>(null);

  // Two-segment articulated leg refs (upper hip/shoulder + lower knee/hock)
  const flUpperRef = useRef<THREE.Group>(null);
  const flLowerRef = useRef<THREE.Group>(null);
  const frUpperRef = useRef<THREE.Group>(null);
  const frLowerRef = useRef<THREE.Group>(null);

  const blUpperRef = useRef<THREE.Group>(null);
  const blLowerRef = useRef<THREE.Group>(null);
  const brUpperRef = useRef<THREE.Group>(null);
  const brLowerRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const dir = spec.clockwise ? -1 : 1;

    // Periodic graceful leap envelope (0 during normal trot/walk, smooth parabolic arc during leap)
    const cyclePhase = (t * spec.leapFreq + spec.phase) % (Math.PI * 2);
    const leapWindow = Math.max(0, Math.sin(cyclePhase) - 0.35) / 0.65; // ~32% of cycle is an airborne leap
    const leapArc = Math.sin(leapWindow * Math.PI); // 0 -> 1 -> 0 smooth jump height
    const isLeaping = leapWindow > 0.02;

    // Slight burst of forward speed during the leap
    const theta = spec.phase + t * spec.speed * dir + leapArc * 0.03 * dir;
    const x = Math.cos(theta) * spec.radiusX;
    const z = Math.sin(theta) * spec.radiusZ;

    const dx = -Math.sin(theta) * spec.radiusX * dir;
    const dz = Math.cos(theta) * spec.radiusZ * dir;
    const heading = Math.atan2(dx, dz);

    // Natural 4-beat / trot gait blended into leaping posture
    const gaitSpeed = 6.2;
    const gA = t * gaitSpeed + spec.phase * 2.1;
    const gB = gA + Math.PI;

    const walkLift = Math.abs(Math.sin(gA)) * 0.08;
    const jumpHeight = leapArc * 1.45;

    // Spine pitch: tilts nose-up at leap takeoff, levels at apex, tilts nose-down for landing
    const leapSlope = Math.cos(leapWindow * Math.PI) * leapWindow;
    const spinePitch = isLeaping
      ? -leapSlope * 0.34
      : Math.sin(gA * 2) * 0.025;

    if (rootRef.current) {
      rootRef.current.position.set(x, -5.45 + walkLift + jumpHeight, z);
      rootRef.current.rotation.y = heading;
      // Subtle banking into the circular path
      rootRef.current.rotation.z = dir * 0.06;
    }

    if (spineRef.current) {
      spineRef.current.rotation.x = spinePitch;
    }

    // Front legs: during walk/trot, realistic shoulder swing + knee bend on swing recovery;
    // during leap, both front legs tuck gracefully forward/upward!
    const flSwing = Math.sin(gA);
    const frSwing = Math.sin(gB);
    const flKnee = Math.max(0, Math.cos(gA)) * 0.85;
    const frKnee = Math.max(0, Math.cos(gB)) * 0.85;

    if (flUpperRef.current && flLowerRef.current) {
      flUpperRef.current.rotation.x = THREE.MathUtils.lerp(
        flSwing * 0.58,
        -0.88,
        leapArc,
      );
      flLowerRef.current.rotation.x = THREE.MathUtils.lerp(
        flKnee,
        1.32,
        leapArc,
      );
    }
    if (frUpperRef.current && frLowerRef.current) {
      frUpperRef.current.rotation.x = THREE.MathUtils.lerp(
        frSwing * 0.58,
        -0.72,
        leapArc,
      );
      frLowerRef.current.rotation.x = THREE.MathUtils.lerp(
        frKnee,
        1.18,
        leapArc,
      );
    }

    // Hind legs: anatomical Z-bend hock push-off; during leap, trail powerfully behind!
    const blSwing = Math.sin(gB);
    const brSwing = Math.sin(gA);
    const blHock = -0.35 - Math.max(0, -Math.cos(gB)) * 0.65;
    const brHock = -0.35 - Math.max(0, -Math.cos(gA)) * 0.65;

    if (blUpperRef.current && blLowerRef.current) {
      blUpperRef.current.rotation.x = THREE.MathUtils.lerp(
        blSwing * 0.54 + 0.15,
        0.92,
        leapArc,
      );
      blLowerRef.current.rotation.x = THREE.MathUtils.lerp(
        blHock,
        -0.55,
        leapArc,
      );
    }
    if (brUpperRef.current && brLowerRef.current) {
      brUpperRef.current.rotation.x = THREE.MathUtils.lerp(
        brSwing * 0.54 + 0.15,
        0.78,
        leapArc,
      );
      brLowerRef.current.rotation.x = THREE.MathUtils.lerp(
        brHock,
        -0.45,
        leapArc,
      );
    }

    // Neck & head counter-balance naturally during stride & leap
    if (neckRef.current && headRef.current) {
      neckRef.current.rotation.x =
        0.38 - spinePitch * 0.55 + Math.sin(gA) * 0.05;
      headRef.current.rotation.x =
        -0.25 + spinePitch * 0.35 + Math.cos(gA) * 0.04;
    }

    if (tailRef.current) {
      tailRef.current.rotation.x = -0.7 + leapArc * 0.45 + Math.sin(gA * 2) * 0.12;
    }
  });

  return (
    <group ref={rootRef} scale={spec.scale}>
      <group ref={spineRef}>
        {/* Muscular Ribcage & Torso */}
        <mesh position={[0, 1.08, 0.05]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <capsuleGeometry args={[0.27, 0.72, 10, 18]} />
          <meshStandardMaterial color="#875d36" roughness={0.68} metalness={0.08} />
        </mesh>

        {/* Rounded Hindquarters / Rump */}
        <mesh position={[0, 1.07, -0.36]} castShadow>
          <sphereGeometry args={[0.26, 16, 16]} />
          <meshStandardMaterial color="#7d5430" roughness={0.68} metalness={0.08} />
        </mesh>

        {/* Broad Chest & Cream Winter Ruff */}
        <mesh position={[0, 1.08, 0.42]} rotation={[0.25, 0, 0]} castShadow>
          <sphereGeometry args={[0.265, 16, 16]} />
          <meshStandardMaterial color="#a67c52" roughness={0.72} metalness={0.05} />
        </mesh>
        <mesh position={[0, 1.15, 0.52]} rotation={[0.45, 0, 0]}>
          <coneGeometry args={[0.18, 0.36, 12]} />
          <meshStandardMaterial color="#e6d6be" roughness={0.82} />
        </mesh>

        {/* Festive Gilded Collar & Sleigh Bell */}
        <mesh position={[0, 1.24, 0.45]} rotation={[Math.PI / 2.5, 0, 0]}>
          <torusGeometry args={[0.235, 0.032, 10, 24]} />
          <meshStandardMaterial
            color={colorTheme.goldPrimary}
            metalness={0.92}
            roughness={0.18}
          />
        </mesh>
        <mesh position={[0, 1.04, 0.67]}>
          <sphereGeometry args={[0.058, 12, 12]} />
          <meshStandardMaterial
            color={colorTheme.goldPrimary}
            metalness={0.95}
            roughness={0.12}
          />
        </mesh>

        {/* Articulated Neck + Head + Sculpted Antlers */}
        <group ref={neckRef} position={[0, 1.22, 0.44]} rotation={[0.38, 0, 0]}>
          <mesh position={[0, 0.28, 0]} castShadow>
            <cylinderGeometry args={[0.135, 0.21, 0.62, 14]} />
            <meshStandardMaterial color="#875d36" roughness={0.68} metalness={0.08} />
          </mesh>

          <group ref={headRef} position={[0, 0.6, 0.04]} rotation={[-0.25, 0, 0]}>
            {/* Cranium */}
            <mesh castShadow>
              <sphereGeometry args={[0.17, 14, 14]} />
              <meshStandardMaterial color="#875d36" roughness={0.64} />
            </mesh>
            {/* Tapered Muzzle */}
            <mesh position={[0, -0.05, 0.22]} rotation={[Math.PI / 2.1, 0, 0]}>
              <cylinderGeometry args={[0.075, 0.125, 0.3, 12]} />
              <meshStandardMaterial color="#9e7147" roughness={0.66} />
            </mesh>
            {/* Dark Velvet Nose */}
            <mesh position={[0, -0.04, 0.37]}>
              <sphereGeometry args={[0.048, 10, 10]} />
              <meshStandardMaterial color="#2a1518" roughness={0.35} />
            </mesh>
            {/* Ears */}
            <mesh position={[-0.15, 0.13, -0.04]} rotation={[0.15, 0, 0.72]}>
              <coneGeometry args={[0.045, 0.17, 8]} />
              <meshStandardMaterial color="#754d29" roughness={0.68} />
            </mesh>
            <mesh position={[0.15, 0.13, -0.04]} rotation={[0.15, 0, -0.72]}>
              <coneGeometry args={[0.045, 0.17, 8]} />
              <meshStandardMaterial color="#754d29" roughness={0.68} />
            </mesh>

            {/* Sweeping Multi-Tined Caribou / Reindeer Antlers */}
            {[-1, 1].map((side) => (
              <group
                key={side}
                position={[side * 0.09, 0.16, -0.04]}
                rotation={[-0.28, 0, side * -0.26]}
              >
                {/* Lower Main Beam */}
                <mesh position={[0, 0.22, -0.04]} rotation={[-0.22, 0, 0]}>
                  <cylinderGeometry args={[0.018, 0.026, 0.46, 8]} />
                  <meshStandardMaterial color="#e5c787" metalness={0.65} roughness={0.34} />
                </mesh>
                {/* Upper Curved Beam */}
                <mesh position={[side * 0.05, 0.52, -0.02]} rotation={[0.35, 0, side * -0.18]}>
                  <cylinderGeometry args={[0.012, 0.018, 0.36, 8]} />
                  <meshStandardMaterial color="#e5c787" metalness={0.65} roughness={0.34} />
                </mesh>
                {/* Forward Brow Tine */}
                <mesh position={[0, 0.15, 0.12]} rotation={[1.05, 0, 0]}>
                  <cylinderGeometry args={[0.012, 0.018, 0.24, 8]} />
                  <meshStandardMaterial color="#e5c787" metalness={0.65} roughness={0.34} />
                </mesh>
                {/* Mid Bez Tine */}
                <mesh position={[side * 0.04, 0.36, 0.08]} rotation={[0.72, 0, side * -0.2]}>
                  <cylinderGeometry args={[0.011, 0.017, 0.22, 8]} />
                  <meshStandardMaterial color="#e5c787" metalness={0.65} roughness={0.34} />
                </mesh>
                {/* Crown Fork */}
                <mesh position={[side * 0.12, 0.62, -0.06]} rotation={[-0.25, 0, side * -0.52]}>
                  <cylinderGeometry args={[0.01, 0.015, 0.2, 8]} />
                  <meshStandardMaterial color="#e5c787" metalness={0.65} roughness={0.34} />
                </mesh>
              </group>
            ))}
          </group>
        </group>

        {/* Short White-Tipped Tail */}
        <mesh ref={tailRef} position={[0, 1.2, -0.6]} rotation={[-0.7, 0, 0]}>
          <coneGeometry args={[0.065, 0.2, 8]} />
          <meshStandardMaterial color="#efe3cf" roughness={0.75} />
        </mesh>

        {/* Articulated Front-Left Leg (Shoulder + Knee + Cannon + Hoof) */}
        <group ref={flUpperRef} position={[-0.15, 0.96, 0.34]}>
          <mesh position={[0, -0.22, 0]} castShadow>
            <cylinderGeometry args={[0.062, 0.044, 0.44, 10]} />
            <meshStandardMaterial color="#7d5430" roughness={0.68} />
          </mesh>
          <group ref={flLowerRef} position={[0, -0.44, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.032, 0.44, 10]} />
              <meshStandardMaterial color="#6e4928" roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.45, 0.02]}>
              <cylinderGeometry args={[0.035, 0.044, 0.07, 10]} />
              <meshStandardMaterial color="#1d1526" roughness={0.45} />
            </mesh>
          </group>
        </group>

        {/* Articulated Front-Right Leg */}
        <group ref={frUpperRef} position={[0.15, 0.96, 0.34]}>
          <mesh position={[0, -0.22, 0]} castShadow>
            <cylinderGeometry args={[0.062, 0.044, 0.44, 10]} />
            <meshStandardMaterial color="#7d5430" roughness={0.68} />
          </mesh>
          <group ref={frLowerRef} position={[0, -0.44, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.032, 0.44, 10]} />
              <meshStandardMaterial color="#6e4928" roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.45, 0.02]}>
              <cylinderGeometry args={[0.035, 0.044, 0.07, 10]} />
              <meshStandardMaterial color="#1d1526" roughness={0.45} />
            </mesh>
          </group>
        </group>

        {/* Articulated Hind-Left Leg (Thigh + Hock Joint + Cannon + Hoof) */}
        <group ref={blUpperRef} position={[-0.16, 0.98, -0.35]}>
          <mesh position={[0, -0.22, -0.04]} rotation={[0.18, 0, 0]} castShadow>
            <cylinderGeometry args={[0.076, 0.046, 0.46, 10]} />
            <meshStandardMaterial color="#77502d" roughness={0.68} />
          </mesh>
          <group ref={blLowerRef} position={[0, -0.43, -0.09]}>
            <mesh position={[0, -0.23, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.032, 0.46, 10]} />
              <meshStandardMaterial color="#6b4727" roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.46, 0.02]}>
              <cylinderGeometry args={[0.035, 0.044, 0.07, 10]} />
              <meshStandardMaterial color="#1d1526" roughness={0.45} />
            </mesh>
          </group>
        </group>

        {/* Articulated Hind-Right Leg */}
        <group ref={brUpperRef} position={[0.16, 0.98, -0.35]}>
          <mesh position={[0, -0.22, -0.04]} rotation={[0.18, 0, 0]} castShadow>
            <cylinderGeometry args={[0.076, 0.046, 0.46, 10]} />
            <meshStandardMaterial color="#77502d" roughness={0.68} />
          </mesh>
          <group ref={brLowerRef} position={[0, -0.43, -0.09]}>
            <mesh position={[0, -0.23, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.032, 0.46, 10]} />
              <meshStandardMaterial color="#6b4727" roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.46, 0.02]}>
              <cylinderGeometry args={[0.035, 0.044, 0.07, 10]} />
              <meshStandardMaterial color="#1d1526" roughness={0.45} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

export function BackgroundReindeer({ colorTheme }: BackgroundReindeerProps) {
  const snowFloorTex = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 128);
    grad.addColorStop(0, 'rgba(30, 12, 54, 0.28)');
    grad.addColorStop(0.55, 'rgba(59, 25, 102, 0.14)');
    grad.addColorStop(1, 'rgba(6, 2, 13, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      snowFloorTex?.dispose();
    };
  }, [snowFloorTex]);

  return (
    <group>
      {snowFloorTex && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -5.52, 0]} receiveShadow>
          <planeGeometry args={[52, 52]} />
          <meshBasicMaterial map={snowFloorTex} transparent depthWrite={false} />
        </mesh>
      )}

      {REINDEER_SPECS.map((spec, idx) => (
        <ReindeerActor key={idx} spec={spec} colorTheme={colorTheme} />
      ))}
    </group>
  );
}
