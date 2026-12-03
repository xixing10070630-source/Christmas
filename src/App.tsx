import { useCallback, useRef, useState } from 'react';
import { ControlDock } from './components/hud/ControlDock';
import { PolaroidModal } from './components/hud/PolaroidModal';
import { VisionWindow } from './components/hud/VisionWindow';
import { SceneCanvas } from './components/three/SceneCanvas';
import {
  HandTrackingSnapshot,
  PerformanceStats,
  PinchFinger,
  PolaroidItem,
  TreeMode,
} from './types/tree';
import {
  createInitialPolaroids,
  resizeImageFileToDataUrl,
} from './utils/polaroidPresets';
import { LUXURY_COLOR_THEMES } from './utils/treeMath';

export default function App() {
  const [mode, setMode] = useState<TreeMode>('FORMED');
  const [themeIndex, setThemeIndex] = useState(0);
  const [giftBurstTrigger, setGiftBurstTrigger] = useState(0);

  const [polaroids, setPolaroids] = useState<PolaroidItem[]>(() =>
    createInitialPolaroids(),
  );
  const [initialPresets] = useState<PolaroidItem[]>(() => polaroids);
  const [selectedPolaroidId, setSelectedPolaroidId] = useState<number | null>(
    null,
  );
  const [resetCameraSignal, setResetCameraSignal] = useState(0);
  const [perfStats, setPerfStats] = useState<PerformanceStats>({
    fps: 60,
    frameTimeMs: 16.7,
  });

  const handTrackingRef = useRef<HandTrackingSnapshot>({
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
  });

  // Tracks which Polaroid index will open on the next pinch gesture
  const polaroidCursorRef = useRef(0);

  const colorTheme = LUXURY_COLOR_THEMES[themeIndex % LUXURY_COLOR_THEMES.length];

  const handleShakeBurstAndColor = useCallback(() => {
    setThemeIndex((prev) => (prev + 1) % LUXURY_COLOR_THEMES.length);
    setGiftBurstTrigger((prev) => prev + 1);
  }, []);

  const handleSelectPolaroid = useCallback(
    (id: number | null) => {
      if (id !== null) {
        polaroidCursorRef.current = (id + 1) % polaroids.length;
      }
      setSelectedPolaroidId(id);
    },
    [polaroids.length],
  );

  // Pinch opens the current Polaroid in sequence; opening the hand returns to the prior tree state,
  // and the subsequent pinch displays the next Polaroid.
  const handlePinchPolaroid = useCallback(
    (_finger: PinchFinger) => {
      const nextId = polaroidCursorRef.current;
      polaroidCursorRef.current = (nextId + 1) % polaroids.length;
      setSelectedPolaroidId(nextId);
    },
    [polaroids.length],
  );

  const handleDismissPolaroid = useCallback(() => {
    setSelectedPolaroidId(null);
  }, []);

  const handleReplacePhoto = useCallback(
    (id: number, newUrl: string, newTitle?: string) => {
      setPolaroids((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                imageUrl: newUrl,
                title: newTitle ?? item.title,
                isCustom: true,
              }
            : item,
        ),
      );
    },
    [],
  );

  const handleResetPhoto = useCallback(
    (id: number) => {
      const original = initialPresets.find((p) => p.id === id);
      if (!original) return;
      setPolaroids((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                imageUrl: original.imageUrl,
                title: original.title,
                isCustom: false,
              }
            : item,
        ),
      );
    },
    [initialPresets],
  );

  const handleBatchUploadPhotos = useCallback(async (files: FileList) => {
    const fileArray = Array.from(files).slice(0, 10);
    const processed = await Promise.all(
      fileArray.map(async (file) => {
        const url = await resizeImageFileToDataUrl(file);
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 24);
        return { url, title: cleanName };
      }),
    );

    setPolaroids((prev) =>
      prev.map((item, idx) => {
        const replacement = processed[idx];
        if (!replacement) return item;
        return {
          ...item,
          imageUrl: replacement.url,
          title: replacement.title || item.title,
          isCustom: true,
        };
      }),
    );
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#06020d] select-none">
      {/* Full-Viewport 3D Luxury Christmas Tree, Milky Way & Leaping Reindeer */}
      <div className="absolute inset-0 z-0">
        <SceneCanvas
          mode={mode}
          colorTheme={colorTheme}
          giftBurstTrigger={giftBurstTrigger}
          polaroids={polaroids}
          selectedPolaroidId={selectedPolaroidId}
          onSelectPolaroid={(id) => handleSelectPolaroid(id)}
          handTrackingRef={handTrackingRef}
          resetCameraSignal={resetCameraSignal}
          onStatsUpdate={setPerfStats}
        />
      </div>

      {/* Minimal Top Brand Title & Static Performance Readout */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between gap-6 px-6 pt-5">
        <div className="max-w-xl">
          <h1 className="font-display text-lg font-semibold tracking-wider text-[#f5d061] sm:text-2xl">
            Grand Luxury Christmas Tree
          </h1>
          <div className="mt-1 text-xs tracking-widest text-purple-200/80 sm:text-sm">
            Merry Christmas
          </div>
        </div>

        {/* Real-time 60fps Performance Monitor & Mode Readout */}
        <div className="shrink-0 rounded-xl border border-[#d4af37]/30 bg-[#0e061d]/88 px-3.5 py-2 text-right">
          <div className="font-mono-tabular text-xs font-medium text-[#f5d061]">
            {perfStats.fps} FPS · {perfStats.frameTimeMs.toFixed(1)} ms
          </div>
          <div className="mt-0.5 text-[11px] text-purple-200/80">
            状态 · {mode === 'FORMED' ? '聚合成树 (FORMED)' : '混沌释放 (CHAOS)'}
          </div>
        </div>
      </header>

      {/* Single-Row Bottom-Center Collapsible Luxury Control Dock */}
      <ControlDock
        mode={mode}
        onSetMode={setMode}
        onTriggerBurstAndColor={handleShakeBurstAndColor}
        onOpenPolaroidGallery={() => handleSelectPolaroid(0)}
        onBatchUploadPhotos={handleBatchUploadPhotos}
        onResetCamera={() => setResetCameraSignal((n) => n + 1)}
      />

      {/* Bottom-Right Collapsible Dual-Hand Vision Gesture Control Window */}
      <VisionWindow
        mode={mode}
        isPolaroidOpen={selectedPolaroidId !== null}
        onGestureModeChange={setMode}
        onPinchPolaroid={handlePinchPolaroid}
        onDismissPolaroid={handleDismissPolaroid}
        onShakeBurstAndColor={handleShakeBurstAndColor}
        handTrackingRef={handTrackingRef}
      />

      {/* Single-Card Polaroid Showcase Modal */}
      <PolaroidModal
        polaroids={polaroids}
        selectedId={selectedPolaroidId}
        onSelectId={handleSelectPolaroid}
        onReplacePhoto={handleReplacePhoto}
        onResetPhoto={handleResetPhoto}
      />
    </main>
  );
}
