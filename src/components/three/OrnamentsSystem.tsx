import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ColorThemePreset, TreeMode } from '../../types/tree';
import {
  CHAOS_OUTER_RADIUS,
  createSeededRng,
  sampleSpherePoint,
  sampleTreeConePoint,
} from '../../utils/treeMath';

interface OrnamentsSystemProps {
  mode: TreeMode;
  colorTheme: ColorThemePreset;
  giftBurstTrigger: number;
}

interface OrnamentDatum {
  targetPos: THREE.Vector3;
  chaosPos: THREE.Vector3;
  targetRot: THREE.Euler;
  chaosRot: THREE.Euler;
  baseScale: number;
  weightLambda: number;
  phase: number;
  currentPos: THREE.Vector3;
  currentQuat: THREE.Quaternion;
  isGoldAccent: boolean;
}

interface BurstGift {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  age: number;
  maxAge: number;
  scale: number;
}

const GIFT_COUNT = 56;
const BAUBLE_COUNT = 156;
const LIGHT_COUNT = 260;
const BURST_GIFT_COUNT = 48;

const _mat4 = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _bobPos = new THREE.Vector3();
const _spinEuler = new THREE.Euler();
const _spinQuat = new THREE.Quaternion();
const _tmpCol = new THREE.Color();
const _tmpGold = new THREE.Color();
const _tmpPrim = new THREE.Color();
const _tmpLight = new THREE.Color();

export function OrnamentsSystem({
  mode,
  colorTheme,
  giftBurstTrigger,
}: OrnamentsSystemProps) {
  const giftBodyRef = useRef<THREE.InstancedMesh>(null);
  const giftRibbonARef = useRef<THREE.InstancedMesh>(null);
  const giftRibbonBRef = useRef<THREE.InstancedMesh>(null);
  const baubleRef = useRef<THREE.InstancedMesh>(null);
  const lightRef = useRef<THREE.InstancedMesh>(null);

  const burstBodyRef = useRef<THREE.InstancedMesh>(null);
  const burstRibARef = useRef<THREE.InstancedMesh>(null);
  const burstRibBRef = useRef<THREE.InstancedMesh>(null);
  const lastBurstTriggerRef = useRef(giftBurstTrigger);

  const {
    gifts,
    baubles,
    lights,
    burstGifts,
    giftGeo,
    ribbonAGeo,
    ribbonBGeo,
    baubleGeo,
    lightGeo,
    giftMat,
    ribbonMat,
    baubleMat,
    lightMat,
    burstMat,
  } = useMemo(() => {
    const rng = createSeededRng(9092026);
    const initialFormed = mode === 'FORMED';

    // 1. Heavy Gift Boxes
    const giftList: OrnamentDatum[] = [];
    for (let i = 0; i < GIFT_COUNT; i++) {
      const isBaseSkirt = i < 24;
      let tx = 0;
      let ty = 0;
      let tz = 0;

      if (isBaseSkirt) {
        const angle = (i / 24) * Math.PI * 2 + (rng() - 0.5) * 0.25;
        const r = 3.2 + rng() * 2.5;
        tx = Math.cos(angle) * r;
        ty = -4.95 + rng() * 0.35;
        tz = Math.sin(angle) * r;
      } else {
        [tx, ty, tz] = sampleTreeConePoint(rng, {
          minHeightRatio: 0.06,
          maxHeightRatio: 0.62,
          shellBias: 0.85,
          radialJitter: 0.14,
        });
      }

      const [cx, cy, cz] = sampleSpherePoint(rng, 6.5, CHAOS_OUTER_RADIUS * 0.92, 1.5);
      const targetPos = new THREE.Vector3(tx, ty, tz);
      const chaosPos = new THREE.Vector3(cx, cy, cz);
      const targetRot = new THREE.Euler(
        isBaseSkirt ? 0 : (rng() - 0.5) * 0.35,
        rng() * Math.PI * 2,
        isBaseSkirt ? 0 : (rng() - 0.5) * 0.35,
      );
      const chaosRot = new THREE.Euler(
        rng() * Math.PI * 2,
        rng() * Math.PI * 2,
        rng() * Math.PI * 2,
      );

      giftList.push({
        targetPos,
        chaosPos,
        targetRot,
        chaosRot,
        baseScale: (isBaseSkirt ? 1.24 : 0.92) + rng() * 0.46,
        weightLambda: 2.1 + rng() * 0.5,
        phase: rng() * Math.PI * 2,
        currentPos: (initialFormed ? targetPos : chaosPos).clone(),
        currentQuat: new THREE.Quaternion().setFromEuler(
          initialFormed ? targetRot : chaosRot,
        ),
        isGoldAccent: i % 3 === 0,
      });
    }

    // 2. Light Colorful Ornaments (Baubles)
    const baubleList: OrnamentDatum[] = [];
    for (let i = 0; i < BAUBLE_COUNT; i++) {
      const [tx, ty, tz] = sampleTreeConePoint(rng, {
        minHeightRatio: 0.06,
        maxHeightRatio: 0.93,
        shellBias: 0.9,
        radialJitter: 0.12,
      });
      const [cx, cy, cz] = sampleSpherePoint(rng, 5.5, CHAOS_OUTER_RADIUS * 0.98, 1.6);

      const targetPos = new THREE.Vector3(tx, ty, tz);
      const chaosPos = new THREE.Vector3(cx, cy, cz);
      const targetRot = new THREE.Euler(0, rng() * Math.PI * 2, 0);
      const chaosRot = new THREE.Euler(
        rng() * Math.PI,
        rng() * Math.PI * 2,
        rng() * Math.PI,
      );

      baubleList.push({
        targetPos,
        chaosPos,
        targetRot,
        chaosRot,
        baseScale: 0.72 + rng() * 0.54,
        weightLambda: 4.4 + rng() * 1.1,
        phase: rng() * Math.PI * 2,
        currentPos: (initialFormed ? targetPos : chaosPos).clone(),
        currentQuat: new THREE.Quaternion().setFromEuler(
          initialFormed ? targetRot : chaosRot,
        ),
        isGoldAccent: i % 2 === 0,
      });
    }

    // 3. Ultra-Light Accent Lights (Toned down for normal refined brilliance)
    const lightList: OrnamentDatum[] = [];
    for (let i = 0; i < LIGHT_COUNT; i++) {
      const [tx, ty, tz] = sampleTreeConePoint(rng, {
        minHeightRatio: 0.03,
        maxHeightRatio: 0.97,
        shellBias: 0.94,
        radialJitter: 0.14,
      });
      const [cx, cy, cz] = sampleSpherePoint(rng, 4.0, CHAOS_OUTER_RADIUS * 1.06, 1.6);

      const targetPos = new THREE.Vector3(tx, ty, tz);
      const chaosPos = new THREE.Vector3(cx, cy, cz);

      lightList.push({
        targetPos,
        chaosPos,
        targetRot: new THREE.Euler(),
        chaosRot: new THREE.Euler(),
        baseScale: 0.55 + rng() * 0.5,
        weightLambda: 7.8 + rng() * 2.0,
        phase: rng() * Math.PI * 2,
        currentPos: (initialFormed ? targetPos : chaosPos).clone(),
        currentQuat: new THREE.Quaternion(),
        isGoldAccent: i % 2 === 0,
      });
    }

    // 4. Center-Burst Celebratory Gifts Pool
    const burstPool: BurstGift[] = [];
    for (let i = 0; i < BURST_GIFT_COUNT; i++) {
      burstPool.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        age: 0,
        maxAge: 3.6,
        scale: 0,
      });
    }

    const gGeo = new THREE.BoxGeometry(0.6, 0.52, 0.6);
    const rAGeo = new THREE.BoxGeometry(0.625, 0.545, 0.13);
    const rBGeo = new THREE.BoxGeometry(0.13, 0.545, 0.625);
    const bGeo = new THREE.SphereGeometry(0.23, 20, 20);
    const lGeo = new THREE.SphereGeometry(0.072, 10, 10);

    const gMat = new THREE.MeshStandardMaterial({
      metalness: 0.42,
      roughness: 0.36,
    });
    const rMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d4af37'),
      metalness: 0.9,
      roughness: 0.18,
    });
    const bMat = new THREE.MeshPhysicalMaterial({
      metalness: 0.86,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    const lMat = new THREE.MeshBasicMaterial({
      toneMapped: false,
    });
    const brMat = new THREE.MeshStandardMaterial({
      metalness: 0.45,
      roughness: 0.3,
    });

    return {
      gifts: giftList,
      baubles: baubleList,
      lights: lightList,
      burstGifts: burstPool,
      giftGeo: gGeo,
      ribbonAGeo: rAGeo,
      ribbonBGeo: rBGeo,
      baubleGeo: bGeo,
      lightGeo: lGeo,
      giftMat: gMat,
      ribbonMat: rMat,
      baubleMat: bMat,
      lightMat: lMat,
      burstMat: brMat,
    };
  }, []);

  // Dynamically recolor ornaments when colorTheme cycles
  useEffect(() => {
    ribbonMat.color.set(colorTheme.goldPrimary);

    if (giftBodyRef.current) {
      for (let i = 0; i < gifts.length; i++) {
        const g = gifts[i];
        if (g.isGoldAccent) {
          _tmpCol.set(colorTheme.goldWarm);
        } else {
          _tmpPrim.set(colorTheme.primaryDeep);
          _tmpCol.set(colorTheme.primaryMid).lerp(_tmpPrim, (i % 3) * 0.28);
        }
        giftBodyRef.current.setColorAt(i, _tmpCol);
      }
      if (giftBodyRef.current.instanceColor) giftBodyRef.current.instanceColor.needsUpdate = true;
    }

    if (baubleRef.current) {
      for (let i = 0; i < baubles.length; i++) {
        const b = baubles[i];
        if (b.isGoldAccent) {
          _tmpGold.set(colorTheme.goldPrimary);
          _tmpCol.set(colorTheme.goldWarm).lerp(_tmpGold, (i % 4) * 0.25);
        } else {
          _tmpPrim.set(colorTheme.primaryLight);
          _tmpCol.set(colorTheme.primaryMid).lerp(_tmpPrim, (i % 4) * 0.25);
        }
        baubleRef.current.setColorAt(i, _tmpCol);
      }
      if (baubleRef.current.instanceColor) baubleRef.current.instanceColor.needsUpdate = true;
    }

    if (lightRef.current) {
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (l.isGoldAccent) {
          _tmpLight.set(colorTheme.goldPrimary).multiplyScalar(0.95);
        } else {
          _tmpLight.set(colorTheme.garlandA).multiplyScalar(0.95);
        }
        lightRef.current.setColorAt(i, _tmpLight);
      }
      if (lightRef.current.instanceColor) lightRef.current.instanceColor.needsUpdate = true;
    }

    if (burstBodyRef.current) {
      for (let i = 0; i < BURST_GIFT_COUNT; i++) {
        if (i % 2 === 0) {
          _tmpCol.set(colorTheme.primaryMid);
        } else {
          _tmpCol.set(colorTheme.goldWarm);
        }
        burstBodyRef.current.setColorAt(i, _tmpCol);
      }
      if (burstBodyRef.current.instanceColor) burstBodyRef.current.instanceColor.needsUpdate = true;
    }
  }, [colorTheme, gifts, baubles, lights, ribbonMat]);

  // Trigger fountain burst of gift boxes erupting from the center of the tree
  useEffect(() => {
    if (giftBurstTrigger === lastBurstTriggerRef.current) return;
    lastBurstTriggerRef.current = giftBurstTrigger;

    for (let i = 0; i < BURST_GIFT_COUNT; i++) {
      const bg = burstGifts[i];
      const angle = (i / BURST_GIFT_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const speed = 5.5 + Math.random() * 7.5;
      const upVel = 4.2 + Math.random() * 6.5;

      bg.active = true;
      bg.age = 0;
      bg.maxAge = 3.2 + Math.random() * 1.4;
      bg.scale = 0.95 + Math.random() * 0.6;
      bg.pos.set(
        (Math.random() - 0.5) * 0.9,
        0.5 + Math.random() * 2.2,
        (Math.random() - 0.5) * 0.9,
      );
      bg.vel.set(Math.cos(angle) * speed, upVel, Math.sin(angle) * speed);
      bg.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      bg.rotVel.set(
        (Math.random() - 0.5) * 5.0,
        (Math.random() - 0.5) * 5.0,
        (Math.random() - 0.5) * 5.0,
      );
    }
  }, [giftBurstTrigger, burstGifts]);

  useEffect(() => {
    return () => {
      giftGeo.dispose();
      ribbonAGeo.dispose();
      ribbonBGeo.dispose();
      baubleGeo.dispose();
      lightGeo.dispose();
      giftMat.dispose();
      ribbonMat.dispose();
      baubleMat.dispose();
      lightMat.dispose();
      burstMat.dispose();
    };
  }, [
    giftGeo,
    ribbonAGeo,
    ribbonBGeo,
    baubleGeo,
    lightGeo,
    giftMat,
    ribbonMat,
    baubleMat,
    lightMat,
    burstMat,
  ]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const isFormed = mode === 'FORMED';

    // 1. Heavy Gift Boxes
    const gBody = giftBodyRef.current;
    const gRibA = giftRibbonARef.current;
    const gRibB = giftRibbonBRef.current;
    if (gBody && gRibA && gRibB) {
      for (let i = 0; i < gifts.length; i++) {
        const item = gifts[i];
        const destPos = isFormed ? item.targetPos : item.chaosPos;
        const destRot = isFormed ? item.targetRot : item.chaosRot;

        const alpha = 1 - Math.exp(-item.weightLambda * dt);
        item.currentPos.lerp(destPos, alpha);

        _targetQuat.setFromEuler(destRot);
        if (!isFormed) {
          _spinEuler.set(
            Math.sin(t * 0.35 + item.phase) * 0.25,
            t * 0.2 + item.phase,
            Math.cos(t * 0.3 + item.phase) * 0.25,
          );
          _spinQuat.setFromEuler(_spinEuler);
          _targetQuat.multiply(_spinQuat);
        }
        item.currentQuat.slerp(_targetQuat, alpha);

        _bobPos.copy(item.currentPos);
        if (!isFormed) {
          _bobPos.y += Math.sin(t * 0.7 + item.phase) * 0.2;
        }
        _scaleVec.setScalar(item.baseScale);
        _mat4.compose(_bobPos, item.currentQuat, _scaleVec);

        gBody.setMatrixAt(i, _mat4);
        gRibA.setMatrixAt(i, _mat4);
        gRibB.setMatrixAt(i, _mat4);
      }
      gBody.instanceMatrix.needsUpdate = true;
      gRibA.instanceMatrix.needsUpdate = true;
      gRibB.instanceMatrix.needsUpdate = true;
    }

    // 2. Light Baubles
    const bMesh = baubleRef.current;
    if (bMesh) {
      for (let i = 0; i < baubles.length; i++) {
        const item = baubles[i];
        const destPos = isFormed ? item.targetPos : item.chaosPos;
        const destRot = isFormed ? item.targetRot : item.chaosRot;
        const alpha = 1 - Math.exp(-item.weightLambda * dt);

        item.currentPos.lerp(destPos, alpha);
        _targetQuat.setFromEuler(destRot);
        item.currentQuat.slerp(_targetQuat, alpha);

        _bobPos.copy(item.currentPos);
        _bobPos.y += Math.sin(t * 1.05 + item.phase) * (isFormed ? 0.03 : 0.22);

        _scaleVec.setScalar(item.baseScale);
        _mat4.compose(_bobPos, item.currentQuat, _scaleVec);
        bMesh.setMatrixAt(i, _mat4);
      }
      bMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Ultra-Light Accent Lights (Calm steady breathing, no rapid flashing)
    const lMesh = lightRef.current;
    if (lMesh) {
      for (let i = 0; i < lights.length; i++) {
        const item = lights[i];
        const destPos = isFormed ? item.targetPos : item.chaosPos;
        const alpha = 1 - Math.exp(-item.weightLambda * dt);

        item.currentPos.lerp(destPos, alpha);

        _bobPos.copy(item.currentPos);
        const flutter = isFormed ? 0.03 : 0.28;
        _bobPos.x += Math.sin(t * 1.4 + item.phase) * flutter;
        _bobPos.y += Math.cos(t * 1.2 + item.phase) * flutter;

        const twinkle = 0.85 + 0.18 * Math.sin(t * 1.7 + item.phase * 1.5);
        _scaleVec.setScalar(item.baseScale * twinkle);
        _mat4.compose(_bobPos, item.currentQuat, _scaleVec);
        lMesh.setMatrixAt(i, _mat4);
      }
      lMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Center-Burst Celebratory Gifts Physics
    const brBody = burstBodyRef.current;
    const brRibA = burstRibARef.current;
    const brRibB = burstRibBRef.current;
    if (brBody && brRibA && brRibB) {
      for (let i = 0; i < BURST_GIFT_COUNT; i++) {
        const bg = burstGifts[i];
        if (!bg.active) {
          _scaleVec.setScalar(0);
          _bobPos.set(0, -100, 0);
          _mat4.compose(_bobPos, _targetQuat, _scaleVec);
        } else {
          bg.age += dt;
          if (bg.age >= bg.maxAge) {
            bg.active = false;
            _scaleVec.setScalar(0);
            _bobPos.set(0, -100, 0);
            _mat4.compose(_bobPos, _targetQuat, _scaleVec);
          } else {
            // Gravity & air drag
            bg.vel.y -= 11.5 * dt;
            bg.vel.multiplyScalar(Math.max(0.92, 1 - 0.35 * dt));
            bg.pos.addScaledVector(bg.vel, dt);

            // Stage floor bounce
            if (bg.pos.y < -5.15) {
              bg.pos.y = -5.15;
              bg.vel.y = Math.abs(bg.vel.y) * 0.42;
              bg.vel.x *= 0.78;
              bg.vel.z *= 0.78;
            }

            bg.rot.x += bg.rotVel.x * dt;
            bg.rot.y += bg.rotVel.y * dt;
            bg.rot.z += bg.rotVel.z * dt;
            _targetQuat.setFromEuler(bg.rot);

            const fadeOut =
              bg.age > bg.maxAge - 0.8 ? Math.max(0, (bg.maxAge - bg.age) / 0.8) : 1;
            const popIn = bg.age < 0.15 ? bg.age / 0.15 : 1;
            _scaleVec.setScalar(bg.scale * fadeOut * popIn);
            _mat4.compose(bg.pos, _targetQuat, _scaleVec);
          }
        }
        brBody.setMatrixAt(i, _mat4);
        brRibA.setMatrixAt(i, _mat4);
        brRibB.setMatrixAt(i, _mat4);
      }
      brBody.instanceMatrix.needsUpdate = true;
      brRibA.instanceMatrix.needsUpdate = true;
      brRibB.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Heavy Gift Boxes + Crossed Gold Ribbons */}
      <instancedMesh
        ref={giftBodyRef}
        args={[giftGeo, giftMat, GIFT_COUNT]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={giftRibbonARef}
        args={[ribbonAGeo, ribbonMat, GIFT_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={giftRibbonBRef}
        args={[ribbonBGeo, ribbonMat, GIFT_COUNT]}
        frustumCulled={false}
      />

      {/* Light Colorful Metallic Ornaments */}
      <instancedMesh
        ref={baubleRef}
        args={[baubleGeo, baubleMat, BAUBLE_COUNT]}
        castShadow
        frustumCulled={false}
      />

      {/* Ultra-Light Accent Lights */}
      <instancedMesh
        ref={lightRef}
        args={[lightGeo, lightMat, LIGHT_COUNT]}
        frustumCulled={false}
      />

      {/* Shake-Triggered Center-Burst Gift Fountain */}
      <instancedMesh
        ref={burstBodyRef}
        args={[giftGeo, burstMat, BURST_GIFT_COUNT]}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={burstRibARef}
        args={[ribbonAGeo, ribbonMat, BURST_GIFT_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={burstRibBRef}
        args={[ribbonBGeo, ribbonMat, BURST_GIFT_COUNT]}
        frustumCulled={false}
      />
    </group>
  );
}
