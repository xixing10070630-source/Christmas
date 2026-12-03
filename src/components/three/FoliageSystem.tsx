import { useFrame, useThree } from '@react-three/fiber';
import { MutableRefObject, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ColorThemePreset, HandTrackingSnapshot, TreeMode } from '../../types/tree';
import {
  CHAOS_OUTER_RADIUS,
  createSeededRng,
  sampleSpherePoint,
  sampleTreeConePoint,
} from '../../utils/treeMath';

interface FoliageSystemProps {
  mode: TreeMode;
  colorTheme: ColorThemePreset;
  handTrackingRef: MutableRefObject<HandTrackingSnapshot>;
}

const PARTICLE_COUNT = 22000;

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform float uSpinDir;
  uniform float uSpinPhase;

  attribute vec3 aChaosPosition;
  attribute float aShadeMix;
  attribute float aIsGold;
  attribute float aSize;
  attribute float aPhase;
  attribute float aWeight;

  varying float vShadeMix;
  varying float vIsGold;
  varying float vTwinkle;
  varying float vProgress;

  void main() {
    float heightNorm = clamp((position.y - (-5.1)) / 12.6, 0.0, 1.0);
    // Bottom particles lead upward to top particles during tree assembly
    float orderBias = mix(aWeight, heightNorm, 0.72);
    float localProgress = clamp(
      uProgress * 1.28 - orderBias * 0.28,
      0.0,
      1.0
    );
    float smoothP = smoothstep(0.0, 1.0, localProgress);

    vec3 pos = mix(aChaosPosition, position, smoothP);

    // Mid-transition spiral vortex swirl aligned with CW / CCW index-finger rotation
    float midTransition = sin(smoothP * 3.14159265);
    float swirlAngle = midTransition * (2.2 + aWeight * 1.4) * uSpinDir + uSpinPhase * (0.28 + 0.35 * (1.0 - heightNorm));
    float s = sin(swirlAngle);
    float c = cos(swirlAngle);
    pos.xz = mat2(c, -s, s, c) * pos.xz;
    pos.y += midTransition * sin(aPhase * 2.0 + uTime * 0.9) * 0.85;

    // Gentle living breeze & wider cosmic drift in CHAOS
    float driftAmp = mix(0.42, 0.045, smoothP);
    pos.x += sin(uTime * 0.65 + aPhase) * driftAmp;
    pos.y += cos(uTime * 0.55 + aPhase * 1.3) * driftAmp * 0.8;
    pos.z += sin(uTime * 0.72 + aPhase * 0.7) * driftAmp;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Calm, refined shimmer instead of harsh flashing
    float twinkle = 0.88 + 0.12 * sin(uTime * 1.15 + aPhase * 2.1);
    vShadeMix = aShadeMix;
    vIsGold = aIsGold;
    vTwinkle = twinkle;
    vProgress = smoothP;

    float sizeScale = aSize * mix(1.18, 0.94, smoothP);
    gl_PointSize = clamp((sizeScale * uPixelRatio * 105.0) / max(1.0, -mvPosition.z), 1.4, 16.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uPrimaryDeep;
  uniform vec3 uPrimaryMid;
  uniform vec3 uPrimaryLight;
  uniform vec3 uGoldPrimary;
  uniform vec3 uGoldWarm;

  varying float vShadeMix;
  varying float vIsGold;
  varying float vTwinkle;
  varying float vProgress;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    float core = smoothstep(0.5, 0.08, dist);
    float hotCore = smoothstep(0.2, 0.0, dist);

    vec3 primaryCol = mix(
      uPrimaryDeep,
      mix(uPrimaryMid, uPrimaryLight, clamp((vShadeMix - 0.5) * 2.0, 0.0, 1.0)),
      clamp(vShadeMix * 1.6, 0.0, 1.0)
    );
    vec3 goldCol = mix(uGoldWarm, uGoldPrimary, vShadeMix);

    vec3 baseCol = mix(primaryCol, goldCol, vIsGold);
    vec3 finalColor = baseCol * (0.64 + 0.18 * vTwinkle) + baseCol * hotCore * 0.24;
    float alpha = core * mix(0.68, 0.86, vProgress);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

export function FoliageSystem({ mode, colorTheme, handTrackingRef }: FoliageSystemProps) {
  const { gl } = useThree();
  const progressRef = useRef(mode === 'FORMED' ? 1 : 0);
  const spinDirRef = useRef(1);
  const spinPhaseRef = useRef(0);

  const { geometry, material } = useMemo(() => {
    const rng = createSeededRng(7772026);
    const targetPositions = new Float32Array(PARTICLE_COUNT * 3);
    const chaosPositions = new Float32Array(PARTICLE_COUNT * 3);
    const shadeMixes = new Float32Array(PARTICLE_COUNT);
    const isGolds = new Float32Array(PARTICLE_COUNT);
    const sizes = new Float32Array(PARTICLE_COUNT);
    const phases = new Float32Array(PARTICLE_COUNT);
    const weights = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const [tx, ty, tz] = sampleTreeConePoint(rng, {
        minHeightRatio: 0.015,
        maxHeightRatio: 0.995,
        shellBias: 0.58,
        radialJitter: 0.18,
      });
      // Wider chaos dispersion
      const [cx, cy, cz] = sampleSpherePoint(rng, 4.5, CHAOS_OUTER_RADIUS, 1.6);

      targetPositions[i3] = tx;
      targetPositions[i3 + 1] = ty;
      targetPositions[i3 + 2] = tz;

      chaosPositions[i3] = cx;
      chaosPositions[i3 + 1] = cy;
      chaosPositions[i3 + 2] = cz;

      isGolds[i] = rng() > 0.7 ? 1.0 : 0.0;
      shadeMixes[i] = rng();
      sizes[i] = 0.6 + rng() * 1.05;
      phases[i] = rng() * Math.PI * 2;
      weights[i] = rng();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(targetPositions, 3));
    geo.setAttribute('aChaosPosition', new THREE.BufferAttribute(chaosPositions, 3));
    geo.setAttribute('aShadeMix', new THREE.BufferAttribute(shadeMixes, 1));
    geo.setAttribute('aIsGold', new THREE.BufferAttribute(isGolds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aWeight', new THREE.BufferAttribute(weights, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: mode === 'FORMED' ? 1 : 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uSpinDir: { value: 1 },
        uSpinPhase: { value: 0 },
        uPrimaryDeep: { value: new THREE.Color(colorTheme.primaryDeep) },
        uPrimaryMid: { value: new THREE.Color(colorTheme.primaryMid) },
        uPrimaryLight: { value: new THREE.Color(colorTheme.primaryLight) },
        uGoldPrimary: { value: new THREE.Color(colorTheme.goldPrimary) },
        uGoldWarm: { value: new THREE.Color(colorTheme.goldWarm) },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { geometry: geo, material: mat };
  }, [gl]);

  // Sync dynamic color theme uniforms smoothly
  useEffect(() => {
    material.uniforms.uPrimaryDeep.value.set(colorTheme.primaryDeep);
    material.uniforms.uPrimaryMid.value.set(colorTheme.primaryMid);
    material.uniforms.uPrimaryLight.value.set(colorTheme.primaryLight);
    material.uniforms.uGoldPrimary.value.set(colorTheme.goldPrimary);
    material.uniforms.uGoldWarm.value.set(colorTheme.goldWarm);
  }, [colorTheme, material]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const hand = handTrackingRef.current;
    const isSpinning = hand.active && hand.handDetected && hand.fingerSpinDir !== 0;

    if (isSpinning) {
      spinDirRef.current = hand.fingerSpinDir;
      spinPhaseRef.current += hand.fingerSpinDir * Math.max(1.8, hand.fingerSpinSpeed) * dt;
    } else {
      spinPhaseRef.current = THREE.MathUtils.damp(spinPhaseRef.current, 0, 3.5, dt);
    }

    const target = mode === 'FORMED' || isSpinning ? 1 : 0;
    progressRef.current = THREE.MathUtils.damp(
      progressRef.current,
      target,
      isSpinning ? 3.4 : 2.5,
      dt,
    );
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uProgress.value = progressRef.current;
    material.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
    material.uniforms.uSpinDir.value = THREE.MathUtils.damp(
      material.uniforms.uSpinDir.value,
      spinDirRef.current,
      8,
      dt,
    );
    material.uniforms.uSpinPhase.value = spinPhaseRef.current;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
