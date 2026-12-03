export type TreeMode = 'FORMED' | 'CHAOS';

export type HandGesture = 'NONE' | 'OPEN' | 'CLOSED' | 'PINCH' | 'POINT';

export type PinchFinger = 'INDEX' | 'MIDDLE' | 'RING' | 'PINKY' | null;

export interface ColorThemePreset {
  id: string;
  name: string;
  primaryDeep: string;
  primaryMid: string;
  primaryLight: string;
  goldPrimary: string;
  goldWarm: string;
  garlandA: string;
  garlandB: string;
}

export interface PolaroidItem {
  id: number;
  title: string;
  caption: string;
  imageUrl: string;
  isCustom: boolean;
  targetPosition: [number, number, number];
  chaosPosition: [number, number, number];
  targetRotation: [number, number, number];
  chaosRotation: [number, number, number];
  swayPhase: number;
}

export interface HandTrackingSnapshot {
  active: boolean;
  loading: boolean;
  error: string | null;
  gesture: HandGesture;
  pinchFinger: PinchFinger;
  handDetected: boolean;
  handsCount: number;
  /** Normalized [-1, 1] horizontal hand offset from frame center */
  offsetX: number;
  /** Normalized [-1, 1] vertical hand offset from frame center */
  offsetY: number;
  /** Index-finger circular rotation direction: -1 = CCW, 0 = idle, 1 = CW */
  fingerSpinDir: -1 | 0 | 1;
  /** Angular speed (rad/s) of continuous index-finger circling */
  fingerSpinSpeed: number;
  /** Cumulative radians turned by the index finger during active spin */
  fingerSpinAngle: number;
}

export interface PerformanceStats {
  fps: number;
  frameTimeMs: number;
}
