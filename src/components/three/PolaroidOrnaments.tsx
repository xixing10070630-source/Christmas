import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { PolaroidItem, TreeMode } from '../../types/tree';

interface PolaroidOrnamentsProps {
  polaroids: PolaroidItem[];
  mode: TreeMode;
  selectedId: number | null;
  onSelect: (id: number) => void;
}

interface SinglePolaroidProps {
  item: PolaroidItem;
  mode: TreeMode;
  isSelected: boolean;
  onSelect: (id: number) => void;
}

function SinglePolaroid({ item, mode, isSelected, onSelect }: SinglePolaroidProps) {
  const { gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const [photoTexture, setPhotoTexture] = useState<THREE.Texture | null>(null);
  const [photoAspect, setPhotoAspect] = useState(1);

  const initialFormed = mode === 'FORMED';
  const currentPosRef = useRef(
    new THREE.Vector3(...(initialFormed ? item.targetPosition : item.chaosPosition)),
  );
  const currentQuatRef = useRef(
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(...(initialFormed ? item.targetRotation : item.chaosRotation)),
    ),
  );
  const targetVecRef = useRef(new THREE.Vector3());
  const targetQuatRef = useRef(new THREE.Quaternion());
  const targetEulerRef = useRef(new THREE.Euler());

  const textureRef = useRef<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (!active) return;
      const naturalW = img.naturalWidth || img.width || 512;
      const naturalH = img.naturalHeight || img.height || 512;
      const aspect = Math.max(0.25, Math.min(4.0, naturalW / naturalH));

      // Keep exact original aspect ratio with zero cropping; cap max dimension at 1024px for crisp, reliable WebGL VRAM usage
      const maxSide = 1024;
      const scale = Math.min(1, maxSide / Math.max(naturalW, naturalH));
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');

      let nextTexture: THREE.Texture;
      if (ctx) {
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const canvasTex = new THREE.CanvasTexture(canvas);
        canvasTex.colorSpace = THREE.SRGBColorSpace;
        canvasTex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
        canvasTex.needsUpdate = true;
        nextTexture = canvasTex;
      } else {
        const fallbackTex = new THREE.Texture(img);
        fallbackTex.colorSpace = THREE.SRGBColorSpace;
        fallbackTex.needsUpdate = true;
        nextTexture = fallbackTex;
      }

      const prevTex = textureRef.current;
      textureRef.current = nextTexture;
      setPhotoAspect(aspect);
      setPhotoTexture(nextTexture);
      if (prevTex && prevTex !== nextTexture) {
        prevTex.dispose();
      }
    };

    img.onerror = () => {
      if (!active) return;
      setPhotoAspect(1);
    };

    img.src = item.imageUrl;

    return () => {
      active = false;
    };
  }, [item.imageUrl, gl]);

  useEffect(() => {
    return () => {
      textureRef.current?.dispose();
      textureRef.current = null;
    };
  }, []);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const isFormed = mode === 'FORMED';

    const destPosArr = isFormed ? item.targetPosition : item.chaosPosition;
    const destRotArr = isFormed ? item.targetRotation : item.chaosRotation;

    targetVecRef.current.set(destPosArr[0], destPosArr[1], destPosArr[2]);
    targetEulerRef.current.set(destRotArr[0], destRotArr[1], destRotArr[2]);
    targetQuatRef.current.setFromEuler(targetEulerRef.current);

    const alpha = 1 - Math.exp(-3.8 * dt);
    currentPosRef.current.lerp(targetVecRef.current, alpha);
    currentQuatRef.current.slerp(targetQuatRef.current, alpha);

    group.position.copy(currentPosRef.current);
    group.position.y += Math.sin(t * 1.15 + item.swayPhase) * (isFormed ? 0.06 : 0.24);

    group.quaternion.copy(currentQuatRef.current);
    group.rotateZ(Math.sin(t * 0.9 + item.swayPhase) * (isFormed ? 0.04 : 0.08));

    const baseScale = isFormed ? 1.0 : 1.48;
    const hoverScale = isFormed ? 1.14 : 1.62;
    const selectScale = isFormed ? 1.24 : 1.74;
    const targetScale = isSelected ? selectScale : hovered ? hoverScale : baseScale;
    const nextScale = THREE.MathUtils.damp(group.scale.x, targetScale, 8, dt);
    group.scale.setScalar(nextScale);
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(item.id);
  };

  // Classic Polaroid frame proportions around the full uncropped photo aspect ratio
  const maxPhotoSpan = 1.2;
  const photoW = photoAspect >= 1 ? maxPhotoSpan : maxPhotoSpan * photoAspect;
  const photoH = photoAspect >= 1 ? maxPhotoSpan / photoAspect : maxPhotoSpan;
  const padX = 0.11;
  const padTop = 0.11;
  const padBottom = 0.34;
  const cardW = photoW + padX * 2;
  const cardH = photoH + padTop + padBottom;
  const photoOffsetY = (padBottom - padTop) * 0.5;

  return (
    <group
      ref={groupRef}
      scale={initialFormed ? 1.0 : 1.48}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Classic Cream-White Polaroid Card */}
      <mesh castShadow>
        <boxGeometry args={[cardW, cardH, 0.032]} />
        <meshStandardMaterial
          color="#f5f1e6"
          roughness={0.62}
          metalness={0.03}
          emissive={isSelected || hovered ? '#d4af37' : '#000000'}
          emissiveIntensity={isSelected || hovered ? 0.24 : 0}
        />
      </mesh>

      {/* Top Metallic Gold Clip gripping the card */}
      <mesh position={[0, cardH * 0.5 + 0.04, 0]}>
        <boxGeometry args={[0.13, 0.15, 0.052]} />
        <meshStandardMaterial
          color={isSelected || hovered ? '#ffe066' : '#d4af37'}
          metalness={0.92}
          roughness={0.2}
          emissive="#5c4308"
          emissiveIntensity={0.25}
        />
      </mesh>

      {/* Front Photo Surface (Unlit so photo never looks dark/black regardless of angle) */}
      <mesh position={[0, photoOffsetY, 0.018]}>
        <planeGeometry args={[photoW, photoH]} />
        {photoTexture ? (
          <meshBasicMaterial
            key={`front-${photoTexture.uuid}`}
            map={photoTexture}
            color="#f5f2fa"
          />
        ) : (
          <meshBasicMaterial key="front-loading" color="#a855f7" />
        )}
      </mesh>

      {/* Back Photo Surface so Polaroids show their photo from every 360° angle */}
      <mesh position={[0, photoOffsetY, -0.018]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[photoW, photoH]} />
        {photoTexture ? (
          <meshBasicMaterial
            key={`back-${photoTexture.uuid}`}
            map={photoTexture}
            color="#f5f2fa"
          />
        ) : (
          <meshBasicMaterial key="back-loading" color="#a855f7" />
        )}
      </mesh>
    </group>
  );
}

export function PolaroidOrnaments({
  polaroids,
  mode,
  selectedId,
  onSelect,
}: PolaroidOrnamentsProps) {
  return (
    <group>
      {polaroids.map((item) => (
        <SinglePolaroid
          key={item.id}
          item={item}
          mode={mode}
          isSelected={selectedId === item.id}
          onSelect={onSelect}
        />
      ))}
    </group>
  );
}
