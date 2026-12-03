import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ColorThemePreset, TreeMode } from '../../types/tree';
import { TREE_BASE_Y, TREE_HEIGHT } from '../../utils/treeMath';

interface TreeTopperAndPedestalProps {
  mode: TreeMode;
  colorTheme: ColorThemePreset;
}

const FORMED_TOPPER_POS = new THREE.Vector3(0, TREE_BASE_Y + TREE_HEIGHT + 0.82, 0);
const CHAOS_TOPPER_POS = new THREE.Vector3(0, 12.2, -2.5);

/**
 * Builds a sleek, jewel-cut 3D 5-pointed faceted Bethlehem/Moravian star geometry
 * where every arm tapers cleanly to crisp central ridges on front and back.
 */
function createFaceted3DStarGeometry(
  outerRadius = 1.05,
  innerRadius = 0.4,
  depth = 0.34,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const points = 5;

  const frontApex: [number, number, number] = [0, 0, depth];
  const backApex: [number, number, number] = [0, 0, -depth];

  const ring: [number, number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    ring.push([Math.cos(angle) * r, Math.sin(angle) * r, 0]);
  }

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let i = 0; i < ring.length; i++) {
    const curr = ring[i];
    const next = ring[(i + 1) % ring.length];
    // Front facet
    pushTri(frontApex, curr, next);
    // Back facet
    pushTri(backApex, next, curr);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function TreeTopperAndPedestal({
  mode,
  colorTheme,
}: TreeTopperAndPedestalProps) {
  const topperGroupRef = useRef<THREE.Group>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const currentPosRef = useRef(FORMED_TOPPER_POS.clone());

  const { starGeo, miniStarGeo, contactShadowTex } = useMemo(() => {
    const sGeo = createFaceted3DStarGeometry(1.06, 0.38, 0.32);
    const mGeo = createFaceted3DStarGeometry(0.46, 0.17, 0.15);

    let shadowTex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 128);
        grad.addColorStop(0, 'rgba(5, 2, 12, 0.85)');
        grad.addColorStop(0.55, 'rgba(18, 6, 36, 0.45)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
        shadowTex = new THREE.CanvasTexture(canvas);
        shadowTex.colorSpace = THREE.SRGBColorSpace;
      }
    }

    return {
      starGeo: sGeo,
      miniStarGeo: mGeo,
      contactShadowTex: shadowTex,
    };
  }, []);

  useEffect(() => {
    return () => {
      starGeo.dispose();
      miniStarGeo.dispose();
      contactShadowTex?.dispose();
    };
  }, [starGeo, miniStarGeo, contactShadowTex]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const isFormed = mode === 'FORMED';

    if (topperGroupRef.current) {
      const target = isFormed ? FORMED_TOPPER_POS : CHAOS_TOPPER_POS;
      const alpha = 1 - Math.exp(-3.2 * dt);
      currentPosRef.current.lerp(target, alpha);

      topperGroupRef.current.position.copy(currentPosRef.current);
      topperGroupRef.current.position.y += Math.sin(t * 1.2) * 0.06;
      topperGroupRef.current.rotation.y = t * (isFormed ? 0.38 : 0.65);
    }

    if (outerRingRef.current) {
      outerRingRef.current.rotation.x = Math.PI * 0.14 + Math.sin(t * 0.7) * 0.12;
      outerRingRef.current.rotation.y = t * 0.55;
    }

    if (innerRingRef.current) {
      innerRingRef.current.rotation.z = -t * 0.45;
      innerRingRef.current.rotation.x = -Math.PI * 0.18;
    }
  });

  const goldColor = colorTheme.goldPrimary;
  const velvetColor = colorTheme.primaryDeep;

  return (
    <group>
      {/* Sculpted 3D Faceted Bethlehem Star + Armillary Halo Rings */}
      <group ref={topperGroupRef} position={[0, FORMED_TOPPER_POS.y, 0]}>
        {/* 1. Primary Faceted 3D 5-Pointed Gold Star */}
        <mesh geometry={starGeo} castShadow>
          <meshPhysicalMaterial
            color={goldColor}
            metalness={0.94}
            roughness={0.14}
            clearcoat={1.0}
            clearcoatRoughness={0.08}
            emissive={colorTheme.goldWarm}
            emissiveIntensity={0.2}
            flatShading
          />
        </mesh>

        {/* 2. Offset Inner Jewel Star Accent */}
        <mesh geometry={miniStarGeo} rotation={[0, 0, Math.PI / 5]} position={[0, 0, 0.02]}>
          <meshStandardMaterial
            color="#fff3c4"
            metalness={0.85}
            roughness={0.12}
            emissive={colorTheme.primaryLight}
            emissiveIntensity={0.28}
            flatShading
          />
        </mesh>

        {/* 3. Outer Slender 24K Gold Armillary Orbit Ring */}
        <mesh ref={outerRingRef}>
          <torusGeometry args={[1.22, 0.024, 16, 72]} />
          <meshStandardMaterial
            color={goldColor}
            metalness={0.95}
            roughness={0.15}
            emissive={colorTheme.goldWarm}
            emissiveIntensity={0.15}
          />
        </mesh>

        {/* 4. Inner Tilted Halo Ring */}
        <mesh ref={innerRingRef}>
          <torusGeometry args={[1.04, 0.018, 12, 64]} />
          <meshStandardMaterial
            color={colorTheme.primaryLight}
            metalness={0.7}
            roughness={0.2}
            emissive={colorTheme.garlandA}
            emissiveIntensity={0.25}
          />
        </mesh>

        {/* 5. Center Faceted Crystal Cabochon */}
        <mesh position={[0, 0, 0]}>
          <octahedronGeometry args={[0.2, 0]} />
          <meshPhysicalMaterial
            color={colorTheme.primaryLight}
            metalness={0.2}
            roughness={0.08}
            clearcoat={1.0}
            emissive={colorTheme.garlandA}
            emissiveIntensity={0.35}
          />
        </mesh>

        {/* 6. Tapered Brass Mounting Finial Collar */}
        <mesh position={[0, -0.96, 0]}>
          <cylinderGeometry args={[0.14, 0.08, 0.62, 24]} />
          <meshStandardMaterial color={goldColor} metalness={0.92} roughness={0.2} />
        </mesh>

        <pointLight color={colorTheme.goldPrimary} intensity={2.2} distance={8} decay={2} />
      </group>

      {/* Multi-part Luxury Dark Marble & Gilded Brass Pedestal Base */}
      <group position={[0, TREE_BASE_Y - 0.35, 0]}>
        <mesh position={[0, -0.24, 0]} receiveShadow>
          <cylinderGeometry args={[5.9, 6.25, 0.32, 64]} />
          <meshStandardMaterial color="#10081c" metalness={0.25} roughness={0.28} />
        </mesh>

        <mesh position={[0, -0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[5.85, 0.065, 16, 72]} />
          <meshStandardMaterial
            color={goldColor}
            metalness={0.94}
            roughness={0.16}
            emissive="#5a4100"
            emissiveIntensity={0.12}
          />
        </mesh>

        <mesh position={[0, -0.02, 0]} receiveShadow>
          <cylinderGeometry args={[5.35, 5.55, 0.16, 64]} />
          <meshStandardMaterial color={velvetColor} metalness={0.1} roughness={0.82} />
        </mesh>

        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.55, 0.85, 0.65, 32]} />
          <meshStandardMaterial color={goldColor} metalness={0.92} roughness={0.2} />
        </mesh>

        {contactShadowTex && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.41, 0]}>
            <planeGeometry args={[18, 18]} />
            <meshBasicMaterial
              map={contactShadowTex}
              transparent
              depthWrite={false}
              opacity={0.88}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}
