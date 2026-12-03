import { useFrame } from '@react-three/fiber';
import { MutableRefObject, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ColorThemePreset, HandTrackingSnapshot, TreeMode } from '../../types/tree';
import {
  CHAOS_OUTER_RADIUS,
  createSeededRng,
  sampleSpiralCurvePoint,
} from '../../utils/treeMath';

interface PurpleSpiralGarlandProps {
  mode: TreeMode;
  colorTheme: ColorThemePreset;
  handTrackingRef: MutableRefObject<HandTrackingSnapshot>;
}

const NODE_COUNT = 280;

interface GarlandNode {
  t: number;
  targetPos: THREE.Vector3;
  chaosPos: THREE.Vector3;
  currentPos: THREE.Vector3;
  phase: number;
  weightLambda: number;
  strand: number; // 0 = Purple/Primary ribbon, 1 = Gold ribbon
}

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _destPos = new THREE.Vector3();
const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _finalCol = new THREE.Color();

export function PurpleSpiralGarland({
  mode,
  colorTheme,
  handTrackingRef,
}: PurpleSpiralGarlandProps) {
  const bulbsRef = useRef<THREE.InstancedMesh>(null);
  const lineOpacityRef = useRef(mode === 'FORMED' ? 1 : 0);
  const chiralityRef = useRef<1 | -1>(1);
  const spinPhaseRef = useRef(0);
  const riseProgressRef = useRef(mode === 'FORMED' ? 1 : 0);
  const wasSpinningRef = useRef(false);
  const prevModeRef = useRef(mode);

  const { nodes, bulbGeo, bulbMat, lineGeoA, lineGeoB, lineMatA, lineMatB } = useMemo(() => {
    const rng = createSeededRng(5552026);
    const list: GarlandNode[] = [];
    const initialFormed = mode === 'FORMED';
    const halfCount = NODE_COUNT / 2;

    for (let i = 0; i < NODE_COUNT; i++) {
      const strand = i < halfCount ? 0 : 1;
      const localIdx = strand === 0 ? i : i - halfCount;
      const t = localIdx / (halfCount - 1);
      const phaseOffset = strand === 0 ? 0 : Math.PI;

      const [tx, ty, tz] = sampleSpiralCurvePoint(t, 5.2, phaseOffset, 0.34);

      // Expanded CHAOS celestial ribbons
      const waveAngle = t * Math.PI * 3.8 + phaseOffset;
      const waveRadius =
        10.5 + Math.sin(t * Math.PI * 2.2 + strand) * 7.5 + (rng() - 0.5) * 2.5;
      const cx = Math.cos(waveAngle) * waveRadius;
      const cy = (t - 0.5) * 19.0 + Math.sin(t * Math.PI * 4.0 + phaseOffset) * 3.0 + 1.4;
      const cz = Math.sin(waveAngle) * Math.min(CHAOS_OUTER_RADIUS * 0.9, waveRadius);

      const targetPos = new THREE.Vector3(tx, ty, tz);
      const chaosPos = new THREE.Vector3(cx, cy, cz);

      list.push({
        t,
        targetPos,
        chaosPos,
        currentPos: (initialFormed ? targetPos : chaosPos).clone(),
        phase: t * Math.PI * 10 + strand * 1.5,
        weightLambda: 5.8 + rng() * 0.8,
        strand,
      });
    }

    const bGeo = new THREE.SphereGeometry(0.085, 12, 12);
    const bMat = new THREE.MeshBasicMaterial({
      toneMapped: false,
    });

    const posArrA = new Float32Array(halfCount * 3);
    const posArrB = new Float32Array(halfCount * 3);
    for (let i = 0; i < halfCount; i++) {
      const pA = list[i].currentPos;
      posArrA[i * 3] = pA.x;
      posArrA[i * 3 + 1] = pA.y;
      posArrA[i * 3 + 2] = pA.z;

      const pB = list[i + halfCount].currentPos;
      posArrB[i * 3] = pB.x;
      posArrB[i * 3 + 1] = pB.y;
      posArrB[i * 3 + 2] = pB.z;
    }

    const lGeoA = new THREE.BufferGeometry();
    lGeoA.setAttribute('position', new THREE.BufferAttribute(posArrA, 3));
    const lGeoB = new THREE.BufferGeometry();
    lGeoB.setAttribute('position', new THREE.BufferAttribute(posArrB, 3));

    const lMatA = new THREE.LineBasicMaterial({
      color: new THREE.Color(colorTheme.garlandA),
      transparent: true,
      opacity: initialFormed ? 0.56 : 0,
    });
    const lMatB = new THREE.LineBasicMaterial({
      color: new THREE.Color(colorTheme.garlandB),
      transparent: true,
      opacity: initialFormed ? 0.6 : 0,
    });

    return {
      nodes: list,
      bulbGeo: bGeo,
      bulbMat: bMat,
      lineGeoA: lGeoA,
      lineGeoB: lGeoB,
      lineMatA: lMatA,
      lineMatB: lMatB,
    };
  }, []);

  const lineObjA = useMemo(() => new THREE.Line(lineGeoA, lineMatA), [lineGeoA, lineMatA]);
  const lineObjB = useMemo(() => new THREE.Line(lineGeoB, lineMatB), [lineGeoB, lineMatB]);

  // Update Purple & Gold garland bulb colors when theme changes
  useEffect(() => {
    const mesh = bulbsRef.current;
    if (!mesh) return;

    _colA.set(colorTheme.garlandA).multiplyScalar(1.0);
    _colB.set(colorTheme.garlandB).multiplyScalar(1.0);

    lineMatA.color.set(colorTheme.garlandA);
    lineMatB.color.set(colorTheme.garlandB);
    lineMatA.opacity = 0.56 * lineOpacityRef.current;
    lineMatB.opacity = 0.6 * lineOpacityRef.current;

    for (let i = 0; i < nodes.length; i++) {
      _finalCol.copy(nodes[i].strand === 0 ? _colA : _colB);
      mesh.setColorAt(i, _finalCol);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [colorTheme, nodes, lineMatA, lineMatB]);

  useEffect(() => {
    return () => {
      bulbGeo.dispose();
      bulbMat.dispose();
      lineGeoA.dispose();
      lineGeoB.dispose();
      lineMatA.dispose();
      lineMatB.dispose();
    };
  }, [bulbGeo, bulbMat, lineGeoA, lineGeoB, lineMatA, lineMatB]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const isFormed = mode === 'FORMED';
    const halfCount = NODE_COUNT / 2;

    const hand = handTrackingRef.current;
    const isSpinning = hand.active && hand.handDetected && hand.fingerSpinDir !== 0;

    // Trigger bottom-to-top spiral growth when index-finger rotation begins or CHAOS -> FORMED
    if (!wasSpinningRef.current && isSpinning) {
      riseProgressRef.current = 0.03;
      chiralityRef.current = hand.fingerSpinDir as 1 | -1;
    } else if (isSpinning && hand.fingerSpinDir !== chiralityRef.current) {
      chiralityRef.current = hand.fingerSpinDir as 1 | -1;
    } else if (prevModeRef.current === 'CHAOS' && mode === 'FORMED') {
      riseProgressRef.current = 0.03;
    }

    wasSpinningRef.current = isSpinning;
    prevModeRef.current = mode;

    if (isSpinning) {
      const angularRate = Math.max(2.4, hand.fingerSpinSpeed * 1.15);
      spinPhaseRef.current += hand.fingerSpinDir * angularRate * dt;
      riseProgressRef.current = Math.min(
        1,
        riseProgressRef.current + (0.26 + hand.fingerSpinSpeed * 0.075) * dt,
      );
    } else if (isFormed) {
      riseProgressRef.current = Math.min(1, riseProgressRef.current + 0.65 * dt);
    } else {
      riseProgressRef.current = THREE.MathUtils.damp(riseProgressRef.current, 0, 5, dt);
    }

    const showLines = isFormed || isSpinning;
    // Fade out connecting spiral lines completely when in CHAOS so no lines appear inside the nebula
    lineOpacityRef.current = THREE.MathUtils.damp(
      lineOpacityRef.current,
      showLines ? 1 : 0,
      showLines ? 5.5 : 10.0,
      dt,
    );
    const linesVisible = lineOpacityRef.current > 0.015;
    lineObjA.visible = linesVisible;
    lineObjB.visible = linesVisible;
    lineMatA.opacity = 0.56 * lineOpacityRef.current;
    lineMatB.opacity = 0.6 * lineOpacityRef.current;

    const drawCount = showLines
      ? Math.max(2, Math.min(halfCount, Math.round(riseProgressRef.current * halfCount)))
      : halfCount;
    lineGeoA.setDrawRange(0, drawCount);
    lineGeoB.setDrawRange(0, drawCount);

    const mesh = bulbsRef.current;
    const attrA = lineGeoA.attributes.position as THREE.BufferAttribute;
    const attrB = lineGeoB.attributes.position as THREE.BufferAttribute;
    const chirality = chiralityRef.current;
    const spinPhase = spinPhaseRef.current;
    const rise = riseProgressRef.current;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (showLines) {
        const phaseOffset = node.strand === 0 ? 0 : Math.PI;
        const [tx, ty, tz] = sampleSpiralCurvePoint(
          node.t,
          5.2 * chirality,
          phaseOffset + spinPhase,
          0.34,
        );
        _destPos.set(tx, ty, tz);
      } else {
        _destPos.copy(node.chaosPos);
      }

      const speedLambda = isSpinning ? Math.max(node.weightLambda, 11) : node.weightLambda;
      const alpha = 1 - Math.exp(-speedLambda * dt);

      node.currentPos.lerp(_destPos, alpha);
      _pos.copy(node.currentPos);

      if (!showLines) {
        _pos.y += Math.sin(t * 0.9 + node.phase) * 0.25;
      }

      // Reveal garland bulbs progressively from bottom to top along the coiling tip
      const visibleAlongRise = showLines
        ? THREE.MathUtils.clamp((rise + 0.03 - node.t) / 0.06, 0, 1)
        : 1;
      const pulse = (0.88 + 0.18 * Math.sin(node.phase * 1.1 - t * 2.0)) * visibleAlongRise;
      _scale.setScalar(Math.max(0.001, pulse));
      _mat4.compose(_pos, _quat, _scale);
      mesh?.setMatrixAt(i, _mat4);

      if (linesVisible) {
        if (i < halfCount) {
          attrA.setXYZ(i, _pos.x, _pos.y, _pos.z);
        } else {
          attrB.setXYZ(i - halfCount, _pos.x, _pos.y, _pos.z);
        }
      }
    }

    if (mesh) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (linesVisible) {
      attrA.needsUpdate = true;
      attrB.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh
        ref={bulbsRef}
        args={[bulbGeo, bulbMat, NODE_COUNT]}
        frustumCulled={false}
      />
      <primitive object={lineObjA} frustumCulled={false} />
      <primitive object={lineObjB} frustumCulled={false} />
    </group>
  );
}
