import * as THREE from 'three';
import { ColorThemePreset } from '../types/tree';

export const TREE_HEIGHT = 12.6;
export const TREE_BASE_Y = -5.1;
export const TREE_BASE_RADIUS = 5.0;
// Expanded CHAOS sphere radius for a grander, wider cosmic dispersion
export const CHAOS_OUTER_RADIUS = 24.5;

export const LUXURY_COLOR_THEMES: ColorThemePreset[] = [
  {
    id: 'royal-amethyst',
    name: '梦幻紫金',
    primaryDeep: '#2e0652',
    primaryMid: '#6d28d9',
    primaryLight: '#b779ff',
    goldPrimary: '#ffd700',
    goldWarm: '#d4af37',
    garlandA: '#a855f7',
    garlandB: '#f5d061',
  },
  {
    id: 'imperial-crimson',
    name: '绯红鎏金',
    primaryDeep: '#4c0519',
    primaryMid: '#be123c',
    primaryLight: '#fb7185',
    goldPrimary: '#ffd700',
    goldWarm: '#e6b84c',
    garlandA: '#f43f5e',
    garlandB: '#fde047',
  },
  {
    id: 'emerald-sovereign',
    name: '祖母绿金',
    primaryDeep: '#022c22',
    primaryMid: '#059669',
    primaryLight: '#34d399',
    goldPrimary: '#ffd700',
    goldWarm: '#d4af37',
    garlandA: '#10b981',
    garlandB: '#facc15',
  },
  {
    id: 'sapphire-aurora',
    name: '星夜蓝金',
    primaryDeep: '#0f172a',
    primaryMid: '#2563eb',
    primaryLight: '#60a5fa',
    goldPrimary: '#fde68a',
    goldWarm: '#d4af37',
    garlandA: '#38bdf8',
    garlandB: '#fcd34d',
  },
  {
    id: 'rose-champagne',
    name: '玫瑰香槟',
    primaryDeep: '#3b0764',
    primaryMid: '#a21caf',
    primaryLight: '#f0abfc',
    goldPrimary: '#fed7aa',
    goldWarm: '#eab308',
    garlandA: '#e879f9',
    garlandB: '#fde68a',
  },
];

/**
 * Deterministic PRNG for reproducible luxury tree geometry across renders.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Samples a point inside a generous spherical nebula volume for CHAOS state.
 */
export function sampleSpherePoint(
  rng: () => number,
  minRadius: number,
  maxRadius: number,
  centerY = 1.4,
): [number, number, number] {
  const u = rng();
  const v = rng();
  const theta = u * Math.PI * 2;
  const phi = Math.acos(2 * v - 1);
  const r = minRadius + Math.cbrt(rng()) * (maxRadius - minRadius);

  const sinPhi = Math.sin(phi);
  return [
    r * sinPhi * Math.cos(theta),
    centerY + r * Math.cos(phi) * 0.72,
    r * sinPhi * Math.sin(theta),
  ];
}

/**
 * Samples a conical Christmas tree coordinate with subtle tiered bough fullness.
 */
export function sampleTreeConePoint(
  rng: () => number,
  options?: {
    minHeightRatio?: number;
    maxHeightRatio?: number;
    shellBias?: number;
    radialJitter?: number;
  },
): [number, number, number] {
  const minH = options?.minHeightRatio ?? 0.02;
  const maxH = options?.maxHeightRatio ?? 0.99;
  const shellBias = options?.shellBias ?? 0.72;
  const radialJitter = options?.radialJitter ?? 0.16;

  const rawT = rng();
  const heightRatio = minH + (1 - Math.pow(1 - rawT, 0.78)) * (maxH - minH);
  const y = TREE_BASE_Y + heightRatio * TREE_HEIGHT;

  const tierWave = 1 + 0.08 * Math.sin(heightRatio * Math.PI * 9.0);
  const coneRadius = TREE_BASE_RADIUS * Math.pow(1 - heightRatio, 0.92) * tierWave;

  const rNorm =
    shellBias + (1 - shellBias) * Math.sqrt(rng()) + (rng() - 0.5) * radialJitter;
  const radius = Math.max(0.08, coneRadius * rNorm);
  const angle = rng() * Math.PI * 2;

  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
}

/**
 * Evaluates a point along a spiral garland path hugging the conical tree surface.
 */
export function sampleSpiralCurvePoint(
  t: number,
  turns: number,
  phaseOffset = 0,
  radialOffset = 0.28,
): [number, number, number] {
  const clampedT = THREE.MathUtils.clamp(t, 0.03, 0.96);
  const y = TREE_BASE_Y + clampedT * TREE_HEIGHT;
  const tierWave = 1 + 0.06 * Math.sin(clampedT * Math.PI * 9.0);
  const coneRadius =
    TREE_BASE_RADIUS * Math.pow(1 - clampedT, 0.92) * tierWave + radialOffset;
  const angle = clampedT * turns * Math.PI * 2 + phaseOffset;

  return [Math.cos(angle) * coneRadius, y, Math.sin(angle) * coneRadius];
}

/**
 * Detects software WebGL rasterizers (SwiftShader, llvmpipe, WARP) so we can
 * scale expensive multi-pass postprocessing while keeping identical scene content.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}
