import { ChevronLeft, ChevronRight, RotateCcw, Upload, X } from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import { PolaroidItem } from '../../types/tree';
import { resizeImageFileToDataUrl } from '../../utils/polaroidPresets';

interface PolaroidModalProps {
  polaroids: PolaroidItem[];
  selectedId: number | null;
  onSelectId: (id: number | null) => void;
  onReplacePhoto: (id: number, newUrl: string, newTitle?: string) => void;
  onResetPhoto: (id: number) => void;
}

export function PolaroidModal({
  polaroids,
  selectedId,
  onSelectId,
  onReplacePhoto,
  onResetPhoto,
}: PolaroidModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  if (selectedId === null) return null;
  const activeItem = polaroids.find((p) => p.id === selectedId);
  if (!activeItem) return null;

  const handleStep = (delta: number) => {
    const nextId = (activeItem.id + delta + polaroids.length) % polaroids.length;
    onSelectId(nextId);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 24);
      onReplacePhoto(activeItem.id, dataUrl, cleanName || activeItem.title);
    } catch {
      setUploadError('无法读取该图片文件，请选择 JPG / PNG / WebP 格式。');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/70 p-4"
      onClick={() => onSelectId(null)}
    >
      {/* Pure Single Polaroid Frame Showcase */}
      <div
        className="relative flex items-center gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Arrow */}
        <button
          type="button"
          onClick={() => handleStep(-1)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#d4af37]/40 bg-[#120724]/90 text-[#f5d061] shadow-lg transition-colors hover:bg-[#1e0d38]"
          aria-label="上一张拍立得"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        {/* Authentic Polaroid Card */}
        <div className="relative max-w-[78vw] rotate-[-1deg] rounded-sm border-2 border-[#d4af37]/70 bg-[#faf5ec] p-4 pb-10 shadow-[0_28px_70px_rgba(0,0,0,0.75)] sm:p-5 sm:pb-12">
          {/* Top-right Close Button tucked cleanly on frame corner */}
          <button
            type="button"
            onClick={() => onSelectId(null)}
            className="absolute -top-3.5 -right-3.5 flex h-8 w-8 items-center justify-center rounded-full border border-[#d4af37]/60 bg-[#140726] text-[#f5d061] shadow-md transition-colors hover:bg-[#27104a]"
            aria-label="关闭拍立得"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Full Uncropped Photo Aperture preserving exact image proportions */}
          <div className="flex items-center justify-center overflow-hidden border border-[#d4af37]/25 bg-[#1b0a33]">
            <img
              src={activeItem.imageUrl}
              alt={activeItem.title}
              referrerPolicy="no-referrer"
              className="block max-h-[62vh] max-w-[70vw] w-auto h-auto object-contain"
            />
          </div>
        </div>

        {/* Right Arrow */}
        <button
          type="button"
          onClick={() => handleStep(1)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#d4af37]/40 bg-[#120724]/90 text-[#f5d061] shadow-lg transition-colors hover:bg-[#1e0d38]"
          aria-label="下一张拍立得"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Compact Single-Row Action Bar Directly Beneath the Polaroid */}
      <div
        className="mt-5 flex flex-nowrap items-center gap-2.5 rounded-xl border border-[#d4af37]/30 bg-[#110722]/92 px-3.5 py-2 text-xs shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#d4af37] px-3 py-1.5 font-semibold text-[#140726] transition-colors hover:bg-[#f5d061] disabled:opacity-60"
        >
          <Upload className="h-3.5 w-3.5" />
          {uploading ? '处理中…' : '替换此照片'}
        </button>

        {activeItem.isCustom && (
          <button
            type="button"
            onClick={() => onResetPhoto(activeItem.id)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-medium text-purple-100 transition-colors hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            恢复预设
          </button>
        )}
      </div>

      {uploadError && (
        <div
          className="mt-2 rounded-lg border border-rose-400/40 bg-rose-950/80 px-3 py-1.5 text-xs text-rose-200"
          onClick={(e) => e.stopPropagation()}
        >
          {uploadError}
        </div>
      )}
    </div>
  );
}
