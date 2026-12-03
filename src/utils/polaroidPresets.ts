import { PolaroidItem } from '../types/tree';
import {
  CHAOS_OUTER_RADIUS,
  createSeededRng,
  sampleSpherePoint,
} from './treeMath';

interface PresetDefinition {
  title: string;
  caption: string;
  imageUrl: string;
}

const PRESET_DEFINITIONS: PresetDefinition[] = [
  {
    title: 'Christmas Memory 01',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210749_223_2_1099af1f.jpg',
  },
  {
    title: 'Christmas Memory 02',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210751_224_2_9f9848f7.jpg',
  },
  {
    title: 'Christmas Memory 03',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210752_225_2_cfdaa7f6.jpg',
  },
  {
    title: 'Christmas Memory 04',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210754_226_2_502be555.jpg',
  },
  {
    title: 'Christmas Memory 05',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210755_227_2_445d7afe.jpg',
  },
  {
    title: 'Christmas Memory 06',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210756_228_2_5f35a87d.jpg',
  },
  {
    title: 'Christmas Memory 07',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210758_229_2_032c495c.jpg',
  },
  {
    title: 'Christmas Memory 08',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210800_230_2_13358b82.jpg',
  },
  {
    title: 'Christmas Memory 09',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210801_231_2_ee132403.jpg',
  },
  {
    title: 'Christmas Memory 10',
    caption: '',
    imageUrl: '/assets/aistudio/_____20261202210803_232_2_a10bdcea.jpg',
  },
];

// 10 organically staggered 3D positions floating around the Christmas tree with varied heights & depths
const FORMED_RING_POSITIONS: [number, number, number][] = [
  [-6.8, 3.1, 3.4],
  [-7.9, -0.6, 4.9],
  [-5.5, -2.1, 1.8],
  [-7.1, 1.6, -2.5],
  [-4.6, 3.9, -5.2],
  [4.5, 2.7, -5.6],
  [6.4, 4.2, -1.9],
  [7.8, 0.7, -0.3],
  [5.9, -1.9, 3.8],
  [7.6, 1.9, 4.3],
];

// Organic per-card yaw offsets (rad) and tilts so Polaroids wrap around the tree at varied sideways angles
const FORMED_ROTATION_VARIATIONS: [number, number, number][] = [
  [-0.14, 0.22, -0.22],
  [0.12, -0.14, 0.18],
  [-0.22, 0.36, -0.12],
  [0.18, -0.3, 0.26],
  [-0.12, 0.18, -0.28],
  [0.2, -0.22, 0.16],
  [-0.18, 0.34, 0.24],
  [0.1, -0.45, -0.2],
  [-0.16, -0.28, 0.28],
  [0.22, 0.15, -0.18],
];

export function createInitialPolaroids(): PolaroidItem[] {
  const rng = createSeededRng(20261225);

  return PRESET_DEFINITIONS.map((preset, index) => {
    const [tx, ty, tz] = FORMED_RING_POSITIONS[index] ?? [0, 1.0, 7.0];
    const radialYaw = Math.atan2(tx, tz);
    const [pitch, yawOffset, roll] = FORMED_ROTATION_VARIATIONS[index] ?? [0, 0, 0];

    const [cx, cy, cz] = sampleSpherePoint(rng, 9.0, CHAOS_OUTER_RADIUS * 0.82, 1.5);

    return {
      id: index,
      title: preset.title,
      caption: preset.caption,
      imageUrl: preset.imageUrl,
      isCustom: false,
      targetPosition: [tx, ty, tz],
      chaosPosition: [cx, cy, cz],
      targetRotation: [pitch, radialYaw + yawOffset, roll],
      chaosRotation: [
        (rng() - 0.5) * 0.9,
        (rng() - 0.5) * Math.PI * 1.4,
        (rng() - 0.5) * 0.7,
      ],
      swayPhase: rng() * Math.PI * 2,
    };
  });
}

/**
 * Preserves the uploaded image's exact original aspect ratio (no cropping) while
 * capping very large dimensions so GPU textures stay crisp and fast.
 */
export function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result);
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const maxSide = 1280;
        if (img.width <= maxSide && img.height <= maxSide) {
          resolve(rawDataUrl);
          return;
        }
        const scale = maxSide / Math.max(img.width, img.height);
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
