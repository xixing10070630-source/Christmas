import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { createSeededRng } from '../../utils/treeMath';

const STAR_COUNT = 3200;
const MILKY_WAY_COUNT = 2200;
const TOTAL_COUNT = STAR_COUNT + MILKY_WAY_COUNT;

const galaxyVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aAlpha;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vAlpha;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.78 + 0.22 * sin(uTime * 0.9 + aPhase);
    vColor = aColor;
    vTwinkle = twinkle;
    vAlpha = aAlpha;

    gl_PointSize = clamp((aSize * uPixelRatio * 95.0) / max(1.0, -mvPosition.z), 1.0, 9.0);
  }
`;

const galaxyFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    float radial = smoothstep(0.5, 0.04, dist);
    gl_FragColor = vec4(vColor * vTwinkle, radial * vAlpha);
  }
`;

export function StarlightGalaxy() {
  const { gl } = useThree();

  const { geometry, material } = useMemo(() => {
    const rng = createSeededRng(12252026);
    const positions = new Float32Array(TOTAL_COUNT * 3);
    const colors = new Float32Array(TOTAL_COUNT * 3);
    const sizes = new Float32Array(TOTAL_COUNT);
    const phases = new Float32Array(TOTAL_COUNT);
    const alphas = new Float32Array(TOTAL_COUNT);

    const starWhite = new THREE.Color('#f5f3ff');
    const starGold = new THREE.Color('#fde68a');
    const starViolet = new THREE.Color('#c084fc');
    const nebulaIndigo = new THREE.Color('#4c1d95');
    const nebulaOrchid = new THREE.Color('#a855f7');
    const nebulaGold = new THREE.Color('#f5d061');
    const tmpColor = new THREE.Color();

    // 1. Background Celestial Starfield Dome
    for (let i = 0; i < STAR_COUNT; i++) {
      const i3 = i * 3;
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const radius = 52 + rng() * 58;

      positions[i3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i3 + 1] = radius * Math.cos(phi) * 0.85 + 6;
      positions[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      const roll = rng();
      if (roll < 0.55) tmpColor.copy(starWhite);
      else if (roll < 0.82) tmpColor.copy(starViolet);
      else tmpColor.copy(starGold);

      colors[i3] = tmpColor.r;
      colors[i3 + 1] = tmpColor.g;
      colors[i3 + 2] = tmpColor.b;

      sizes[i] = 0.7 + rng() * 1.4;
      phases[i] = rng() * Math.PI * 2;
      alphas[i] = 0.35 + rng() * 0.55;
    }

    // 2. Diagonal Milky Way Galactic Stardust Band
    const tiltMatrix = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(0.46, 0.25, -0.58),
    );
    const vec = new THREE.Vector3();

    for (let i = 0; i < MILKY_WAY_COUNT; i++) {
      const idx = STAR_COUNT + i;
      const i3 = idx * 3;

      const angle = rng() * Math.PI * 2;
      const radius = 56 + rng() * 34;
      // Gaussian-like concentration near galactic plane
      const bandOffset = (rng() + rng() + rng() - 1.5) * 8.5;

      vec.set(
        Math.cos(angle) * radius,
        bandOffset,
        Math.sin(angle) * radius,
      );
      vec.applyMatrix4(tiltMatrix);
      vec.y += 8;

      positions[i3] = vec.x;
      positions[i3 + 1] = vec.y;
      positions[i3 + 2] = vec.z;

      const roll = rng();
      if (roll < 0.45) {
        tmpColor.copy(nebulaIndigo).lerp(nebulaOrchid, rng());
      } else if (roll < 0.8) {
        tmpColor.copy(nebulaOrchid).lerp(starWhite, rng() * 0.5);
      } else {
        tmpColor.copy(nebulaGold);
      }

      colors[i3] = tmpColor.r;
      colors[i3 + 1] = tmpColor.g;
      colors[i3 + 2] = tmpColor.b;

      sizes[idx] = 1.2 + rng() * 2.4;
      phases[idx] = rng() * Math.PI * 2;
      alphas[idx] = 0.14 + rng() * 0.36;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      },
      vertexShader: galaxyVertexShader,
      fragmentShader: galaxyFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { geometry: geo, material: mat };
  }, [gl]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
