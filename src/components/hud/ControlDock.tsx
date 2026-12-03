import {
  ChevronDown,
  ChevronUp,
  Gift,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Trees,
} from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import { TreeMode } from '../../types/tree';

interface ControlDockProps {
  mode: TreeMode;
  onSetMode: (mode: TreeMode) => void;
  onTriggerBurstAndColor: () => void;
  onOpenPolaroidGallery: () => void;
  onBatchUploadPhotos: (files: FileList) => Promise<void>;
  onResetCamera: () => void;
}

export function ControlDock({
  mode,
  onSetMode,
  onTriggerBurstAndColor,
  onOpenPolaroidGallery,
  onBatchUploadPhotos,
  onResetCamera,
}: ControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [uploadingBatch, setUploadingBatch] = useState(false);
  const batchInputRef = useRef<HTMLInputElement>(null);

  const handleBatchFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingBatch(true);
    try {
      await onBatchUploadPhotos(files);
    } finally {
      setUploadingBatch(false);
      e.target.value = '';
    }
  };

  return (
    <div className="pointer-events-none fixed bottom-5 left-5 z-20 flex max-w-[calc(100vw-316px)] flex-col items-start">
      {/* Collapse / Expand Toggle */}
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        className="pointer-events-auto mb-1 inline-flex items-center gap-1 whitespace-nowrap rounded-t-lg border border-b-0 border-[#d4af37]/30 bg-[#100820]/90 px-3 py-0.5 text-[11px] font-medium text-[#f5d061] transition-colors hover:bg-[#1b0e36]"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            展开控制栏
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            收起控制栏
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#d4af37]/35 bg-[#0f071f]/92 px-2.5 py-1.5 shadow-2xl">
          {/* State Machine Toggle */}
          <div className="flex shrink-0 flex-nowrap items-center gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
            <button
              type="button"
              onClick={() => onSetMode('FORMED')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'FORMED'
                  ? 'bg-[#d4af37] text-[#140726]'
                  : 'text-purple-100/80 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Trees className="h-3.5 w-3.5" />
              聚合成树
            </button>
            <button
              type="button"
              onClick={() => onSetMode('CHAOS')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'CHAOS'
                  ? 'bg-[#9333ea] text-white'
                  : 'text-purple-100/80 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              混沌释放
            </button>
          </div>

          {/* Gift Burst & Color Cycle */}
          <button
            type="button"
            onClick={onTriggerBurstAndColor}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#d4af37]/35 bg-[#d4af37]/15 px-2.5 py-1.5 text-xs font-medium text-[#f5d061] transition-colors hover:bg-[#d4af37]/25"
          >
            <Gift className="h-3.5 w-3.5" />
            喷出礼物 & 换色
          </button>

          {/* Polaroids */}
          <button
            type="button"
            onClick={onOpenPolaroidGallery}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-white/12 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-purple-100 transition-colors hover:border-[#d4af37]/45 hover:bg-white/10"
          >
            拍立得
          </button>

          <input
            ref={batchInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleBatchFiles}
          />
          <button
            type="button"
            disabled={uploadingBatch}
            onClick={() => batchInputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-white/12 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-purple-100 transition-colors hover:border-[#d4af37]/45 hover:bg-white/10 disabled:opacity-60"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            {uploadingBatch ? '导入中…' : '上传照片'}
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-white/12 bg-white/5 p-1.5 text-xs font-medium text-purple-100/90 transition-colors hover:border-[#d4af37]/45 hover:bg-white/10"
            title="重置视角"
            aria-label="重置视角"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
