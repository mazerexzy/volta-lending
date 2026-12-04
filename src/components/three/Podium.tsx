'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Состояние витрины на кадр:
 * x, y, s — где стоит и масштаб; w — включена (свет) 0…1;
 * drop — излучатель опустился сверху, rise — подиум поднялся снизу (интро);
 * dolly — камера «въезжает» в главную банку: детали уходят к зрителю и за края кадра.
 */
export interface PodiumState {
  x: number;
  y: number;
  s: number;
  w: number;
  drop: number;
  rise: number;
  dolly: number;
}

const v = (x: number, y: number) => new THREE.Vector2(x, y);

/** Излучатель: хромированная «тарелка» со ступенями и утопленной линзой снизу */
const EMITTER = [
  v(0, 0.3),
  v(0.42, 0.3),
  v(0.46, 0.28),
  v(0.6, 0.27),
  v(0.64, 0.24),
  v(0.86, 0.2),
  v(0.95, 0.15),
  v(0.985, 0.1),
  v(0.975, 0.05),
  v(0.91, 0.02),
  v(0.89, -0.02),
  v(0.8, -0.03),
  v(0.78, -0.06),
  v(0.63, -0.07),
  v(0.61, -0.1),
  v(0.5, -0.11),
  v(0.48, -0.14),
  v(0.32, -0.15),
  v(0.3, -0.12),
  v(0, -0.12),
];
/** Подиум: тёмный хром, ступени и скосы, сверху стеклянный диск */
const PEDESTAL = [
  v(0, 0.16),
  v(0.56, 0.16),
  v(0.59, 0.13),
  v(0.74, 0.12),
  v(0.78, 0.09),
  v(0.92, 0.07),
  v(0.965, 0.03),
  v(1.0, 0.0),
  v(1.02, -0.06),
  v(1.1, -0.08),
  v(1.14, -0.12),
  v(1.16, -0.3),
  v(1.0, -0.34),
  v(0, -0.34),
];

export function Podium({ color, state }: { color: string; state: PodiumState }) {
  const root = useRef<THREE.Group>(null!);
  const low = useRef<THREE.Group>(null!);
  const high = useRef<THREE.Group>(null!);
  const spot = useRef<THREE.SpotLight>(null!);
  const glow = useRef<THREE.PointLight>(null!);
  const target = useMemo(() => new THREE.Object3D(), []);
  const tint = useMemo(() => new THREE.Color(color), []); // eslint-disable-line react-hooks/exhaustive-deps
  const want = useMemo(() => new THREE.Color(), []);
  const white = useMemo(() => new THREE.Color('#fff4e6'), []);

  const r = useMemo(() => {
    const chrome = new THREE.MeshStandardMaterial({ color: '#d4d7dc', metalness: 1, roughness: 0.13 });
    const darkChrome = new THREE.MeshStandardMaterial({ color: '#3a3d42', metalness: 1, roughness: 0.2 });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#030303', metalness: 0.1, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 });
    const lens = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    const led = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    const ring = new THREE.MeshBasicMaterial({ color, toneMapped: false });

    // кольцо мелких светодиодов на нижней ступени излучателя
    const N = 36;
    const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 8, 6), led, N);
    const m = new THREE.Matrix4();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      m.makeTranslation(Math.cos(a) * 0.7, -0.072, Math.sin(a) * 0.7);
      leds.setMatrixAt(i, m);
    }
    return {
      chrome,
      darkChrome,
      glass,
      lens,
      led,
      ring,
      leds,
      emitter: new THREE.LatheGeometry(EMITTER, 160),
      pedestal: new THREE.LatheGeometry(PEDESTAL, 160),
      lensGeo: new THREE.CircleGeometry(0.3, 64).rotateX(Math.PI / 2).translate(0, -0.121, 0),
      topGeo: new THREE.CircleGeometry(0.56, 96).rotateX(-Math.PI / 2).translate(0, 0.161, 0),
      ringGeo: new THREE.TorusGeometry(0.76, 0.0045, 8, 180).rotateX(Math.PI / 2),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((st, dt) => {
    const g = root.current;
    const w = state.w;
    g.visible = w > 0.005 && state.dolly < 0.98;
    if (!g.visible) return;
    g.position.set(state.x, state.y, state.dolly * 5.2);
    g.scale.setScalar(state.s);
    // интро: излучатель опускается сверху, подиум поднимается; при наезде камеры — разъезжаются
    const split = state.dolly * 2.4;
    high.current.position.y = 1.78 + (1 - state.drop) * 2.8 + split;
    low.current.position.y = -1.74 - (1 - state.rise) * 1.6 - split;

    want.set(color);
    tint.lerp(want, 1 - Math.exp(-5 * dt));
    const pulse = 0.9 + 0.1 * Math.sin(st.clock.elapsedTime * 2.4);
    // линза: тёплый белый с оттенком вкуса — её подхватывает свечение (bloom)
    r.lens.color.copy(white).lerp(tint, 0.25).multiplyScalar(1.5 * w * state.drop);
    r.led.color.copy(white).multiplyScalar(1.6 * w * state.drop * pulse);
    r.ring.color.copy(tint).multiplyScalar(0.9 * w * state.rise);
    spot.current.intensity = 28 * w * state.drop;
    spot.current.color.copy(white).lerp(tint, 0.18);
    glow.current.intensity = 2.2 * w * state.drop;
    glow.current.color.copy(tint);
  });

  return (
    <group ref={root}>
      <group ref={high}>
        <mesh geometry={r.emitter} material={r.chrome} />
        <mesh geometry={r.lensGeo} material={r.lens} />
        <primitive object={r.leds} />
        {/* свет из линзы: главная банка в нём, соседи — в полутьме */}
        <spotLight ref={spot} position={[0, -0.15, 0.1]} target={target} angle={0.42} penumbra={0.9} decay={2} distance={0} />
        <pointLight ref={glow} position={[0, -0.45, 0.25]} distance={2.6} decay={2} />
      </group>
      <group ref={low}>
        <mesh geometry={r.pedestal} material={r.darkChrome} />
        <mesh geometry={r.topGeo} material={r.glass} />
        <mesh geometry={r.ringGeo} material={r.ring} position-y={0.125} />
      </group>
      <primitive object={target} position={[0, -1.2, 0]} />
    </group>
  );
}
