import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BOARD_SPAN } from './boardCoords';

const BASE = BOARD_SPAN + 0.5; // cạnh đế bàn cờ
const SNOW = BOARD_SPAN + 0.62; // cạnh lớp tuyết phủ mép

/** Sọc kẹo gậy Noel đỏ - trắng chéo */
function makeCandyTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fdf6ec';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#c8102e';
  for (let i = -64; i < 128; i += 32) {
    g.beginPath();
    g.moveTo(i, 64);
    g.lineTo(i + 16, 64);
    g.lineTo(i + 16 + 64, 0);
    g.lineTo(i + 64, 0);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(BASE / 0.36, 1);
  return t;
}

/** Quầng sáng băng giá mờ ảo dưới bàn cờ (ảnh nền vẫn nhìn xuyên qua) */
function makeHaloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(240, 248, 255, 0.72)');
  grad.addColorStop(0.45, 'rgba(214, 232, 255, 0.5)');
  grad.addColorStop(0.75, 'rgba(180, 210, 255, 0.2)');
  grad.addColorStop(1, 'rgba(180, 210, 255, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function FrostHalo() {
  const tex = useMemo(makeHaloTexture, []);
  return (
    <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
      <planeGeometry args={[BOARD_SPAN * 2.1, BOARD_SPAN * 2.1]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Đế bàn cờ: mặt đỏ nhung, 4 thành sọc kẹo gậy */
export function ChristmasBase() {
  const candy = useMemo(makeCandyTexture, []);
  return (
    <mesh position={[0, -0.19, 0]} receiveShadow castShadow>
      <boxGeometry args={[BASE, 0.36, BASE]} />
      <meshStandardMaterial attach="material-0" map={candy} roughness={0.45} />
      <meshStandardMaterial attach="material-1" map={candy} roughness={0.45} />
      <meshStandardMaterial attach="material-2" color="#8f1526" roughness={0.6} />
      <meshStandardMaterial attach="material-3" color="#5f0e19" roughness={0.6} />
      <meshStandardMaterial attach="material-4" map={candy} roughness={0.45} />
      <meshStandardMaterial attach="material-5" map={candy} roughness={0.45} />
    </mesh>
  );
}

/** Lớp tuyết phủ mép bàn cờ + ụ tuyết & giọt tuyết rủ xuống thành bàn */
function SnowRim() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const lumps = useMemo(() => {
    const list: { p: [number, number, number]; s: [number, number, number] }[] = [];
    const h = SNOW / 2 - 0.06;
    const n = 34;
    let seed = 7;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i <= n; i++) {
        const u = -h + (i / n) * h * 2;
        const r = 0.15 + rnd() * 0.09;
        const a: [number, number] = side === 0 ? [u, h] : side === 1 ? [u, -h] : side === 2 ? [h, u] : [-h, u];
        list.push({ p: [a[0], 0.035, a[1]], s: [r, r * 0.42, r] });
        if (i % 3 === 1) {
          const out = 0.07;
          const d: [number, number] =
            side === 0 ? [u, h + out] : side === 1 ? [u, -h - out] : side === 2 ? [h + out, u] : [-h - out, u];
          const dr = 0.06 + rnd() * 0.04;
          list.push({ p: [d[0], -0.05, d[1]], s: [dr, dr * 1.9, dr] });
        }
      }
    }
    return list;
  }, []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    lumps.forEach((l, i) => {
      o.position.set(...l.p);
      o.scale.set(...l.s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [lumps]);

  return (
    <group>
      <mesh position={[0, 0, 0]} receiveShadow>
        <boxGeometry args={[SNOW, 0.06, SNOW]} />
        <meshStandardMaterial color="#f7fbff" emissive="#dbeafe" emissiveIntensity={0.25} roughness={0.85} />
      </mesh>
      <instancedMesh ref={ref} args={[undefined, undefined, lumps.length]} receiveShadow>
        <sphereGeometry args={[1, 12, 8]} />
        <meshStandardMaterial color="#f7fbff" emissive="#dbeafe" emissiveIntensity={0.25} roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

const BULB_COLORS = ['#ffd166', '#ff4d6d', '#4ade80', '#7dd3fc', '#fff1c1'];

/** Dây đèn nháy Noel rủ võng quanh 4 thành bàn cờ */
function FairyLights() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const bulbs = useMemo(() => {
    const list: { p: [number, number, number]; c: THREE.Color; phase: number; speed: number }[] = [];
    const h = BASE / 2 + 0.04;
    const span = BASE - 0.3;
    const per = 36;
    const sag = 1.2;
    let k = 0;
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < per; i++) {
        const u = -span / 2 + (i / (per - 1)) * span;
        const frac = ((u + span / 2) % sag) / sag;
        const y = -0.1 - Math.sin(frac * Math.PI) * 0.15;
        const p: [number, number, number] =
          side === 0 ? [u, y, h] : side === 1 ? [u, y, -h] : side === 2 ? [h, y, u] : [-h, y, u];
        list.push({
          p,
          c: new THREE.Color(BULB_COLORS[k % BULB_COLORS.length]),
          phase: (k * 2.39) % (Math.PI * 2),
          speed: 1.4 + (k % 4) * 0.35,
        });
        k++;
      }
    }
    return list;
  }, []);

  const tmp = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    bulbs.forEach((b, i) => {
      o.position.set(...b.p);
      o.scale.setScalar(0.065);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, b.c);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    (m.material as THREE.Material).needsUpdate = true;
  }, [bulbs]);

  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.getElapsedTime();
    bulbs.forEach((b, i) => {
      const k = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * b.speed + b.phase));
      tmp.copy(b.c).multiplyScalar(k);
      m.setColorAt(i, tmp);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, bulbs.length]}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/**
 * Trang trí Noel quanh bàn cờ: quầng sáng băng mờ dưới bàn, tuyết phủ mép, dây đèn nháy.
 * (Bông tuyết 5 cánh rơi được vẽ ở lớp 2D phía trên — xem SnowflakeOverlay.)
 */
export function FestivalBackdrop() {
  return (
    <group>
      <FrostHalo />
      <SnowRim />
      <FairyLights />
    </group>
  );
}
