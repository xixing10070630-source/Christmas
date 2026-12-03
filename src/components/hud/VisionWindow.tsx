import {
  DrawingUtils,
  FilesetResolver,
  HandLandmarker,
  NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import { Camera, CameraOff, ChevronDown, ChevronUp, Hand } from 'lucide-react';
import { MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import { HandGesture, HandTrackingSnapshot, PinchFinger, TreeMode } from '../../types/tree';

interface VisionWindowProps {
  mode: TreeMode;
  isPolaroidOpen: boolean;
  onGestureModeChange: (nextMode: TreeMode) => void;
  onPinchPolaroid: (finger: PinchFinger) => void;
  onDismissPolaroid: () => void;
  onShakeBurstAndColor: () => void;
  handTrackingRef: MutableRefObject<HandTrackingSnapshot>;
}

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function detectPinch(landmarks: NormalizedLandmark[]): PinchFinger {
  if (landmarks.length < 21) return null;
  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const palmScale = Math.max(0.05, dist2D(wrist, landmarks[9]));

  const fingers: {
    finger: Exclude<PinchFinger, null>;
    tip: number;
    pip: number;
    mcp: number;
  }[] = [
    { finger: 'INDEX', tip: 8, pip: 6, mcp: 5 },
    { finger: 'MIDDLE', tip: 12, pip: 10, mcp: 9 },
    { finger: 'RING', tip: 16, pip: 14, mcp: 13 },
    { finger: 'PINKY', tip: 20, pip: 18, mcp: 17 },
  ];

  let bestFinger: Exclude<PinchFinger, null> | null = null;
  let bestRatio = Infinity;

  for (const f of fingers) {
    const ratio = dist2D(thumbTip, landmarks[f.tip]) / palmScale;
    if (ratio < bestRatio) {
      bestRatio = ratio;
      bestFinger = f.finger;
    }
  }

  if (!bestFinger || bestRatio >= 0.34) return null;

  // Reject closed fist: at least 2 of the remaining 3 fingers must be extended,
  // and the pinching fingertip must remain forward of its MCP knuckle.
  let extendedOthers = 0;
  let pinchingFingerForward = false;

  for (const f of fingers) {
    if (f.finger === bestFinger) {
      pinchingFingerForward =
        dist2D(wrist, landmarks[f.tip]) > dist2D(wrist, landmarks[f.mcp]) * 1.05;
    } else if (
      dist2D(wrist, landmarks[f.tip]) > dist2D(wrist, landmarks[f.pip]) * 1.12
    ) {
      extendedOthers += 1;
    }
  }

  if (extendedOthers < 2 || !pinchingFingerForward) {
    return null;
  }

  return bestFinger;
}

function isIndexPointing(landmarks: NormalizedLandmark[]): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const indexExtended =
    dist2D(wrist, landmarks[8]) > dist2D(wrist, landmarks[6]) * 1.15 &&
    dist2D(wrist, landmarks[8]) > dist2D(wrist, landmarks[5]) * 1.3;
  if (!indexExtended) return false;

  // At least 2 of middle/ring/pinky fingers must be curled so it doesn't confuse with OPEN hand
  const otherPairs: [number, number][] = [
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  let curledOthers = 0;
  for (const [tipIdx, pipIdx] of otherPairs) {
    if (dist2D(wrist, landmarks[tipIdx]) <= dist2D(wrist, landmarks[pipIdx]) * 1.12) {
      curledOthers += 1;
    }
  }
  return curledOthers >= 2;
}

function classifyHandGesture(landmarks: NormalizedLandmark[]): HandGesture {
  if (landmarks.length < 21) return 'NONE';
  if (detectPinch(landmarks) !== null) return 'PINCH';
  if (isIndexPointing(landmarks)) return 'POINT';

  const wrist = landmarks[0];
  const fingerPairs: [number, number][] = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];

  let extendedCount = 0;
  for (const [tipIdx, pipIdx] of fingerPairs) {
    if (dist2D(wrist, landmarks[tipIdx]) > dist2D(wrist, landmarks[pipIdx]) * 1.15) {
      extendedCount += 1;
    }
  }

  const thumbExtended =
    dist2D(landmarks[4], landmarks[17]) > dist2D(landmarks[3], landmarks[17]) * 1.12;
  if (thumbExtended) extendedCount += 1;

  if (extendedCount >= 4) return 'OPEN';
  if (extendedCount <= 1) return 'CLOSED';
  return 'NONE';
}

export function VisionWindow({
  mode,
  isPolaroidOpen,
  onGestureModeChange,
  onPinchPolaroid,
  onDismissPolaroid,
  onShakeBurstAndColor,
  handTrackingRef,
}: VisionWindowProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gestureLabel, setGestureLabel] = useState<HandGesture>('NONE');
  const [pinchLabel, setPinchLabel] = useState<PinchFinger>(null);
  const [handsCount, setHandsCount] = useState(0);
  const [comboActive, setComboActive] = useState(false);
  const [spinDirLabel, setSpinDirLabel] = useState<-1 | 0 | 1>(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const lastInferenceTimeRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);

  const gestureStreakRef = useRef<{ gesture: HandGesture; count: number }>({
    gesture: 'NONE',
    count: 0,
  });

  // Pinch edge-trigger + Open-to-dismiss latch (prevents open hand from triggering CHAOS right after closing Polaroid)
  const pinchActiveRef = useRef(false);
  const pinchStreakRef = useRef(0);
  const lastPinchTriggerAtRef = useRef(0);
  const openDismissStreakRef = useRef(0);
  const dismissedByOpenLatchRef = useRef(false);
  const suppressOpenChaosUntilRef = useRef(0);

  // Horizontal shake detector (tracks open hand directly during fist+open combo)
  const shakeTrackerRef = useRef<{
    lastX: number | null;
    lastDir: -1 | 0 | 1;
    anchorX: number;
    reversals: { time: number }[];
    lastBurstAt: number;
    source: 'OPEN_HAND' | 'AVG';
  }>({
    lastX: null,
    lastDir: 0,
    anchorX: 0.5,
    reversals: [],
    lastBurstAt: 0,
    source: 'AVG',
  });

  // Index-finger CW / CCW circular rotation detector
  const fingerSpinTrackerRef = useRef<{
    points: { x: number; y: number; t: number }[];
    lastDir: -1 | 0 | 1;
    smoothedSpeed: number;
    accumAngle: number;
    lastSpinAt: number;
  }>({
    points: [],
    lastDir: 0,
    smoothedSpeed: 0,
    accumAngle: 0,
    lastSpinAt: 0,
  });

  const onGestureModeChangeRef = useRef(onGestureModeChange);
  onGestureModeChangeRef.current = onGestureModeChange;

  const onPinchPolaroidRef = useRef(onPinchPolaroid);
  onPinchPolaroidRef.current = onPinchPolaroid;

  const onDismissPolaroidRef = useRef(onDismissPolaroid);
  onDismissPolaroidRef.current = onDismissPolaroid;

  const onShakeBurstRef = useRef(onShakeBurstAndColor);
  onShakeBurstRef.current = onShakeBurstAndColor;

  const currentModeRef = useRef(mode);
  currentModeRef.current = mode;

  const isPolaroidOpenRef = useRef(isPolaroidOpen);
  isPolaroidOpenRef.current = isPolaroidOpen;

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setCameraActive(false);
    setHandsCount(0);
    setComboActive(false);
    setSpinDirLabel(0);
    setGestureLabel('NONE');
    setPinchLabel(null);
    fingerSpinTrackerRef.current.points = [];
    fingerSpinTrackerRef.current.lastDir = 0;
    fingerSpinTrackerRef.current.smoothedSpeed = 0;
    fingerSpinTrackerRef.current.accumAngle = 0;
    handTrackingRef.current = {
      active: false,
      loading: false,
      error: null,
      gesture: 'NONE',
      pinchFinger: null,
      handDetected: false,
      handsCount: 0,
      offsetX: 0,
      offsetY: 0,
      fingerSpinDir: 0,
      fingerSpinSpeed: 0,
      fingerSpinAngle: 0,
    };
  }, [handTrackingRef]);

  const ensureLandmarker = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;

    const basePrefix = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
    const localWasmDir = new URL(`${basePrefix}/mediapipe-wasm`, window.location.origin).toString();
    const localFileset = await FilesetResolver.forVisionTasks(localWasmDir);

    // Validate local vision_wasm_internal.js & vision_wasm_internal.wasm (status, MIME, WASM header)
    const [loaderResp, binaryResp] = await Promise.all([
      fetch(localFileset.wasmLoaderPath, { credentials: 'same-origin' }),
      fetch(localFileset.wasmBinaryPath, { credentials: 'same-origin' }),
    ]);

    if (!loaderResp.ok) {
      throw new Error(`本地 WASM 引导脚本加载失败 (${loaderResp.status}): ${localFileset.wasmLoaderPath}`);
    }
    const loaderMime = (loaderResp.headers.get('content-type') || '').toLowerCase();
    if (loaderMime.includes('text/html')) {
      throw new Error(`本地 WASM 引导脚本 MIME 异常 (${loaderMime})，请确认文件路径在 public/mediapipe-wasm/`);
    }

    if (!binaryResp.ok) {
      throw new Error(`本地 WASM 二进制加载失败 (${binaryResp.status}): ${localFileset.wasmBinaryPath}`);
    }
    const binaryMime = (binaryResp.headers.get('content-type') || '').toLowerCase();
    if (binaryMime.includes('text/html')) {
      throw new Error(`本地 WASM 二进制 MIME 异常 (${binaryMime})，请确认服务器支持 application/wasm`);
    }

    const [loaderBuf, binaryBuf] = await Promise.all([
      loaderResp.arrayBuffer(),
      binaryResp.arrayBuffer(),
    ]);
    const header = new Uint8Array(binaryBuf, 0, 4);
    const isValidWasm =
      binaryBuf.byteLength > 8 &&
      header[0] === 0x00 &&
      header[1] === 0x61 &&
      header[2] === 0x73 &&
      header[3] === 0x6d;
    if (!isValidWasm) {
      throw new Error('本地 vision_wasm_internal.wasm 文件头校验失败，请检查文件是否完整。');
    }

    const createWithFileset = async (
      fileset: { wasmLoaderPath: string; wasmBinaryPath: string },
      delegate: 'GPU' | 'CPU',
    ) => {
      // Ensure locateFile resolves local .wasm path cleanly before MediaPipe invokes ModuleFactory
      const win = window as Window & {
        Module?: { locateFile?: (path: string, prefix?: string) => string };
      };
      if (win.Module && !win.Module.locateFile) {
        win.Module.locateFile = (file: string) =>
          file.endsWith('.wasm') ? fileset.wasmBinaryPath : file;
      }

      return HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate,
        },
        runningMode: 'VIDEO',
        numHands: 2,
      });
    };

    try {
      try {
        landmarkerRef.current = await createWithFileset(localFileset, 'GPU');
      } catch {
        landmarkerRef.current = await createWithFileset(localFileset, 'CPU');
      }
    } catch {
      // If authenticated preview proxy blocks <script crossorigin="anonymous">,
      // instantiate from verified local same-origin Blob URLs (still 100% local files, never CDN).
      const loaderBlobUrl = URL.createObjectURL(
        new Blob([loaderBuf], { type: 'application/javascript' }),
      );
      const binaryBlobUrl = URL.createObjectURL(
        new Blob([binaryBuf], { type: 'application/wasm' }),
      );
      const blobFileset = {
        wasmLoaderPath: loaderBlobUrl,
        wasmBinaryPath: binaryBlobUrl,
      };
      try {
        try {
          landmarkerRef.current = await createWithFileset(blobFileset, 'GPU');
        } catch {
          landmarkerRef.current = await createWithFileset(blobFileset, 'CPU');
        }
      } finally {
        URL.revokeObjectURL(loaderBlobUrl);
        URL.revokeObjectURL(binaryBlobUrl);
      }
    }

    return landmarkerRef.current;
  }, []);

  const runDetectionLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;

    if (!video || !streamRef.current) return;

    const now = performance.now();
    if (
      landmarker &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      video.currentTime !== lastVideoTimeRef.current &&
      now - lastInferenceTimeRef.current >= 34
    ) {
      lastVideoTimeRef.current = video.currentTime;
      lastInferenceTimeRef.current = now;

      if (canvas && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const result = landmarker.detectForVideo(video, now);
      const ctx = canvas?.getContext('2d');
      if (ctx && canvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }

      const allHands = result.landmarks ?? [];
      const detectedCount = allHands.length;

      if (detectedCount > 0) {
        const drawingUtils = ctx ? new DrawingUtils(ctx) : null;
        let avgPalmX = 0;
        let avgPalmY = 0;
        let openCount = 0;
        let closedCount = 0;
        let pointCount = 0;
        let openHandPalmX: number | null = null;
        let pointIndexTip: { x: number; y: number } | null = null;
        let activePinch: PinchFinger = null;

        const palmIndices = [0, 5, 9, 13, 17];

        for (let h = 0; h < detectedCount; h++) {
          const landmarks = allHands[h];
          if (landmarks.length < 21) continue;

          if (drawingUtils) {
            drawingUtils.drawConnectors(landmarks, HandLandmarker.HAND_CONNECTIONS, {
              color: h === 0 ? '#d4af37' : '#f5d061',
              lineWidth: 2.5,
            });
            drawingUtils.drawLandmarks(landmarks, {
              color: h === 0 ? '#c084fc' : '#f472b6',
              lineWidth: 1,
              radius: 3.2,
            });
          }

          let sx = 0;
          let sy = 0;
          for (const idx of palmIndices) {
            sx += landmarks[idx].x;
            sy += landmarks[idx].y;
          }
          const palmX = sx / palmIndices.length;
          const palmY = sy / palmIndices.length;
          avgPalmX += palmX;
          avgPalmY += palmY;

          const pinch = detectPinch(landmarks);
          if (pinch && !activePinch) {
            activePinch = pinch;
          }

          const g = classifyHandGesture(landmarks);
          if (g === 'OPEN') {
            openCount += 1;
            openHandPalmX = palmX;
          } else if (g === 'CLOSED') {
            closedCount += 1;
          } else if (g === 'POINT') {
            pointCount += 1;
            if (!pointIndexTip) {
              // Mirrored selfie X coordinate so screen-space CW / CCW matches user's visual motion
              pointIndexTip = { x: 1 - landmarks[8].x, y: landmarks[8].y };
            }
          }
        }

        avgPalmX /= detectedCount;
        avgPalmY /= detectedCount;

        // One hand in a fist + the other hand open & shaking keeps the tree FORMED while cycling colors
        const isFistPlusOpenCombo = closedCount >= 1 && openCount >= 1 && !activePinch;

        // Mirrored selfie X coordinate
        const mirroredX = 1 - avgPalmX;
        const rawOffX = (mirroredX - 0.5) * 2;
        const rawOffY = (avgPalmY - 0.5) * 2;
        const deadzone = 0.08;
        const offsetX =
          Math.abs(rawOffX) < deadzone ? 0 : Math.max(-1, Math.min(1, rawOffX));
        const offsetY =
          Math.abs(rawOffY) < deadzone ? 0 : Math.max(-1, Math.min(1, rawOffY));

        // 0. Index-Finger CW / CCW Circular Rotation Tracking
        const spinTracker = fingerSpinTrackerRef.current;
        if (pointIndexTip && !activePinch && !isFistPlusOpenCombo) {
          spinTracker.points.push({ x: pointIndexTip.x, y: pointIndexTip.y, t: now });
          spinTracker.points = spinTracker.points.filter((p) => now - p.t < 720);

          if (spinTracker.points.length >= 4) {
            let minX = Infinity;
            let maxX = -Infinity;
            let minY = Infinity;
            let maxY = -Infinity;
            for (const p of spinTracker.points) {
              if (p.x < minX) minX = p.x;
              if (p.x > maxX) maxX = p.x;
              if (p.y < minY) minY = p.y;
              if (p.y > maxY) maxY = p.y;
            }
            const span = Math.max(maxX - minX, maxY - minY);
            const cx = (minX + maxX) * 0.5;
            const cy = (minY + maxY) * 0.5;
            const prev = spinTracker.points[spinTracker.points.length - 2];
            const curr = spinTracker.points[spinTracker.points.length - 1];

            if (span > 0.038) {
              const v1x = prev.x - cx;
              const v1y = prev.y - cy;
              const v2x = curr.x - cx;
              const v2y = curr.y - cy;
              const r1 = Math.hypot(v1x, v1y);
              const r2 = Math.hypot(v2x, v2y);

              if (r1 > 0.018 && r2 > 0.018) {
                // Screen coordinates (+X right, +Y down): positive dAngle = CW (+1), negative = CCW (-1)
                const dAngle = Math.atan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y);
                const dtSec = Math.max(0.016, (curr.t - prev.t) / 1000);
                if (Math.abs(dAngle) > 0.025 && Math.abs(dAngle) < 1.25) {
                  const dir: -1 | 1 = dAngle > 0 ? 1 : -1;
                  if (spinTracker.lastDir !== 0 && spinTracker.lastDir !== dir) {
                    spinTracker.accumAngle = Math.abs(dAngle);
                  } else {
                    spinTracker.accumAngle += Math.abs(dAngle);
                  }
                  spinTracker.lastDir = dir;
                  const instSpeed = Math.min(10, Math.abs(dAngle) / dtSec);
                  spinTracker.smoothedSpeed = spinTracker.smoothedSpeed * 0.55 + instSpeed * 0.45;
                  spinTracker.lastSpinAt = now;
                }
              }
            }
          }
        } else {
          spinTracker.points = [];
          spinTracker.smoothedSpeed *= 0.7;
          if (now - spinTracker.lastSpinAt > 260) {
            spinTracker.lastDir = 0;
            spinTracker.accumAngle = 0;
          }
        }

        const isActivelySpinning =
          pointCount > 0 &&
          spinTracker.lastDir !== 0 &&
          now - spinTracker.lastSpinAt < 280 &&
          spinTracker.accumAngle > 0.14;
        const activeSpinDir: -1 | 0 | 1 = isActivelySpinning ? spinTracker.lastDir : 0;
        const activeSpinSpeed = isActivelySpinning ? Math.max(1.8, spinTracker.smoothedSpeed) : 0;

        // Rotating the index finger continuously winds the tree into FORMED from bottom to top
        if (
          activeSpinDir !== 0 &&
          spinTracker.accumAngle > 0.25 &&
          !isPolaroidOpenRef.current &&
          currentModeRef.current !== 'FORMED'
        ) {
          onGestureModeChangeRef.current('FORMED');
        }

        // 1. Horizontal Hand Shake Detection (Triggers gift burst + color cycle)
        const tracker = shakeTrackerRef.current;
        if (pointCount > 0 && !isFistPlusOpenCombo) {
          // Avoid false shake triggers while circling index finger
          tracker.lastX = null;
          tracker.lastDir = 0;
          tracker.reversals = [];
        } else {
          const nextSource: 'OPEN_HAND' | 'AVG' = openHandPalmX !== null ? 'OPEN_HAND' : 'AVG';
          const trackX = openHandPalmX !== null ? 1 - openHandPalmX : mirroredX;

          if (tracker.source !== nextSource) {
            tracker.source = nextSource;
            tracker.lastX = trackX;
            tracker.anchorX = trackX;
            tracker.lastDir = 0;
          }

          tracker.reversals = tracker.reversals.filter((r) => now - r.time < 780);

          if (tracker.lastX !== null) {
            const dx = trackX - tracker.lastX;
            const minStep = isFistPlusOpenCombo ? 0.011 : 0.016;
            if (Math.abs(dx) > minStep) {
              const dir: -1 | 1 = dx > 0 ? 1 : -1;
              if (tracker.lastDir === 0) {
                tracker.anchorX = trackX;
              } else if (dir !== tracker.lastDir) {
                const swingSpan = Math.abs(trackX - tracker.anchorX);
                const minSpan = isFistPlusOpenCombo ? 0.048 : 0.075;
                if (swingSpan > minSpan) {
                  tracker.anchorX = trackX;
                  if (isFistPlusOpenCombo) {
                    // In fist + open-hand combo, change color & burst gifts on every shake swing
                    if (now - tracker.lastBurstAt > 260) {
                      tracker.lastBurstAt = now;
                      tracker.reversals = [];
                      onShakeBurstRef.current();
                    }
                  } else {
                    tracker.reversals.push({ time: now });
                  }
                }
              }
              tracker.lastDir = dir;
            }
          }
          tracker.lastX = trackX;

          if (!isFistPlusOpenCombo) {
            const requiredReversals = detectedCount === 2 ? 1 : 2;
            if (
              tracker.reversals.length >= requiredReversals &&
              now - tracker.lastBurstAt > 560
            ) {
              tracker.lastBurstAt = now;
              tracker.reversals = [];
              onShakeBurstRef.current();
            }
          }
        }

        // 2. Thumb + 4 Finger Pinch Detection -> Opens next Polaroid in sequence
        if (activePinch) {
          pinchStreakRef.current += 1;
          if (
            pinchStreakRef.current >= 2 &&
            !pinchActiveRef.current &&
            now - lastPinchTriggerAtRef.current > 520
          ) {
            pinchActiveRef.current = true;
            lastPinchTriggerAtRef.current = now;
            onPinchPolaroidRef.current(activePinch);
          }
        } else {
          pinchStreakRef.current = 0;
          pinchActiveRef.current = false;
        }

        // 3. Open Hand Dismisses Active Polaroid back to prior tree state
        if (isPolaroidOpenRef.current && openCount >= 1 && !activePinch && !isFistPlusOpenCombo) {
          openDismissStreakRef.current += 1;
          if (openDismissStreakRef.current >= 2) {
            openDismissStreakRef.current = 0;
            dismissedByOpenLatchRef.current = true;
            suppressOpenChaosUntilRef.current = now + 900;
            onDismissPolaroidRef.current();
          }
        } else {
          openDismissStreakRef.current = 0;
        }

        // 4. Gesture Mode Resolution
        const resolvedGesture: HandGesture = activePinch
          ? 'PINCH'
          : isFistPlusOpenCombo
            ? 'CLOSED'
            : pointCount > 0
              ? 'POINT'
              : openCount > 0
                ? 'OPEN'
                : closedCount === detectedCount
                  ? 'CLOSED'
                  : 'NONE';

        // Release open-dismiss latch only after leaving OPEN and cooldown expires
        if (
          dismissedByOpenLatchRef.current &&
          resolvedGesture !== 'OPEN' &&
          now >= suppressOpenChaosUntilRef.current
        ) {
          dismissedByOpenLatchRef.current = false;
        }

        if (!isPolaroidOpenRef.current && (resolvedGesture === 'OPEN' || resolvedGesture === 'CLOSED')) {
          if (gestureStreakRef.current.gesture === resolvedGesture) {
            gestureStreakRef.current.count += 1;
          } else {
            gestureStreakRef.current = { gesture: resolvedGesture, count: 1 };
          }

          const neededStreak = isFistPlusOpenCombo ? 2 : 4;
          if (gestureStreakRef.current.count >= neededStreak) {
            if (
              resolvedGesture === 'OPEN' &&
              !dismissedByOpenLatchRef.current &&
              now >= suppressOpenChaosUntilRef.current &&
              currentModeRef.current !== 'CHAOS'
            ) {
              onGestureModeChangeRef.current('CHAOS');
            } else if (resolvedGesture === 'CLOSED' && currentModeRef.current !== 'FORMED') {
              onGestureModeChangeRef.current('FORMED');
            }
          }
        } else {
          gestureStreakRef.current.count = 0;
        }

        handTrackingRef.current = {
          active: true,
          loading: false,
          error: null,
          gesture: resolvedGesture,
          pinchFinger: activePinch,
          handDetected: true,
          handsCount: detectedCount,
          offsetX,
          offsetY,
          fingerSpinDir: activeSpinDir,
          fingerSpinSpeed: activeSpinSpeed,
          fingerSpinAngle: spinTracker.accumAngle,
        };

        setHandsCount((prev) => (prev !== detectedCount ? detectedCount : prev));
        setComboActive((prev) => (prev !== isFistPlusOpenCombo ? isFistPlusOpenCombo : prev));
        setSpinDirLabel((prev) => (prev !== activeSpinDir ? activeSpinDir : prev));
        setGestureLabel((prev) => (prev !== resolvedGesture ? resolvedGesture : prev));
        setPinchLabel((prev) => (prev !== activePinch ? activePinch : prev));
      } else {
        shakeTrackerRef.current.lastX = null;
        shakeTrackerRef.current.lastDir = 0;
        fingerSpinTrackerRef.current.points = [];
        fingerSpinTrackerRef.current.lastDir = 0;
        fingerSpinTrackerRef.current.smoothedSpeed = 0;
        fingerSpinTrackerRef.current.accumAngle = 0;
        pinchStreakRef.current = 0;
        pinchActiveRef.current = false;
        openDismissStreakRef.current = 0;
        if (dismissedByOpenLatchRef.current && now >= suppressOpenChaosUntilRef.current) {
          dismissedByOpenLatchRef.current = false;
        }

        handTrackingRef.current = {
          active: true,
          loading: false,
          error: null,
          gesture: 'NONE',
          pinchFinger: null,
          handDetected: false,
          handsCount: 0,
          offsetX: 0,
          offsetY: 0,
          fingerSpinDir: 0,
          fingerSpinSpeed: 0,
          fingerSpinAngle: 0,
        };
        setHandsCount((prev) => (prev !== 0 ? 0 : prev));
        setComboActive((prev) => (prev ? false : prev));
        setSpinDirLabel((prev) => (prev !== 0 ? 0 : prev));
        setGestureLabel((prev) => (prev !== 'NONE' ? 'NONE' : prev));
        setPinchLabel((prev) => (prev !== null ? null : prev));
      }
    }

    rafRef.current = requestAnimationFrame(runDetectionLoop);
  }, [handTrackingRef]);

  const startCamera = useCallback(async () => {
    setErrorMsg(null);
    setLoadingModel(true);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('当前浏览器环境不支持摄像头采集。');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 320 },
          height: { ideal: 240 },
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraActive(true);
      handTrackingRef.current.active = true;

      await ensureLandmarker();
      setLoadingModel(false);
      rafRef.current = requestAnimationFrame(runDetectionLoop);
    } catch (err) {
      stopCamera();
      setLoadingModel(false);
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? '未获得摄像头权限，可继续使用鼠标与底部控制栏操作。'
          : err instanceof Error && err.message.includes('WASM')
            ? err.message
            : '未能开启摄像头或手势模型加载失败，可直接使用鼠标拖拽与底部按钮控制。';
      setErrorMsg(message);
    }
  }, [ensureLandmarker, handTrackingRef, runDetectionLoop, stopCamera]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      landmarkerRef.current?.close();
    };
  }, []);

  const pinchFingerCn =
    pinchLabel === 'INDEX'
      ? '食指'
      : pinchLabel === 'MIDDLE'
        ? '中指'
        : pinchLabel === 'RING'
          ? '无名指'
          : pinchLabel === 'PINKY'
            ? '小指'
            : '';

  const gestureStatusText = !cameraActive
    ? '待开启 (支持双手识别)'
    : loadingModel
      ? '双手模型加载中…'
      : handsCount === 0
        ? '未检测到手掌'
        : comboActive
          ? '一拳一掌摇动 · 聚合换色喷礼物'
          : gestureLabel === 'PINCH'
            ? `捏合(${pinchFingerCn}) · 展示拍立得`
            : gestureLabel === 'POINT'
              ? spinDirLabel === 1
                ? '食指顺时针旋转 · 从下往上盘旋成树'
                : spinDirLabel === -1
                  ? '食指逆时针旋转 · 从下往上盘旋成树'
                  : '伸出食指画圈 · 控制螺旋盘旋成树'
              : isPolaroidOpen
                ? '张开手掌 · 退回圣诞树'
                : gestureLabel === 'OPEN'
                  ? `检测到 ${handsCount} 只手 · 张手混沌释放`
                  : gestureLabel === 'CLOSED'
                    ? `检测到 ${handsCount} 只手 · 握拳聚合成树`
                    : `追踪 ${handsCount} 只手 · 摇动换色喷礼物`;

  return (
    <aside className="fixed right-5 bottom-5 z-20 w-[272px] max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl border border-[#d4af37]/35 bg-[#0e061d]/92 text-[#f8f3ff] shadow-2xl">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Hand className="h-3.5 w-3.5 shrink-0 text-[#f5d061]" />
          <span className="truncate text-xs font-semibold tracking-wide text-[#f5d061]">
            Vision 双手势视窗
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            disabled={loadingModel}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              cameraActive
                ? 'bg-purple-600/35 text-purple-100 hover:bg-purple-600/55'
                : 'bg-[#d4af37] text-[#140726] hover:bg-[#f5d061]'
            }`}
          >
            {cameraActive ? (
              <>
                <CameraOff className="h-3 w-3" />
                关闭
              </>
            ) : (
              <>
                <Camera className="h-3 w-3" />
                开启
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="flex h-6 w-6 items-center justify-center rounded-md text-purple-200/80 transition-colors hover:bg-white/10 hover:text-white"
            aria-label={collapsed ? '展开 Vision 窗口' : '收起 Vision 窗口'}
          >
            {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      <div className={collapsed ? 'hidden' : 'block'}>
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#06020d]">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`h-full w-full -scale-x-100 object-cover ${
              cameraActive ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover"
          />

          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
              <Camera className="h-6 w-6 text-[#d4af37]/75" />
              <p className="text-[11px] leading-relaxed text-purple-200/80">
                {errorMsg ??
                  '支持双手识别：张手散开、握拳或食指画圈盘旋成树、捏合看拍立得、摇手换色喷礼物。'}
              </p>
              <button
                type="button"
                onClick={startCamera}
                className="mt-0.5 rounded-lg border border-[#d4af37]/45 bg-[#d4af37]/15 px-3 py-1.5 text-[11px] font-semibold text-[#f5d061] transition-colors hover:bg-[#d4af37]/25"
              >
                启用双手识别
              </button>
            </div>
          )}

          {cameraActive && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-5 pb-2">
              <div className="text-[11px] font-medium text-[#f5d061]">
                {gestureStatusText}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-white/10 px-3 py-1.5 text-[11px] text-purple-200/75">
          <span>张手散落 · 食指盘旋成树</span>
          <span className="text-[#d4af37]/85">捏合看照片 · 摇手喷礼物</span>
        </div>
      </div>

      {collapsed && (
        <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-purple-200/80">
          <span className="truncate">{gestureStatusText}</span>
          <span className="shrink-0 text-[#d4af37]/85">已折叠</span>
        </div>
      )}
    </aside>
  );
}
