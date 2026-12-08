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

/** Bộ sinh số ngẫu nhiên cố định (trang trí giống nhau mỗi lần vào) */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

/** Điểm trên chu vi mép bàn: side 0..3, u chạy dọc cạnh */
function rimPoint(side: number, u: number, h: number): [number, number] {
  return side === 0 ? [u, h] : side === 1 ? [u, -h] : side === 2 ? [h, u] : [-h, u];
}

const GREENS = ['#14532d', '#166534', '#15803d', '#1a6b3c'];
const ORNAMENTS = ['#dc2626', '#f5b301', '#dc2626', '#e5e7eb', '#f5b301'];

/** Vòng lá thông phủ tuyết ôm quanh mép bàn + quả châu nhỏ đính trên vòng lá */
function PineGarland() {
  const leafRef = useRef<THREE.InstancedMesh>(null);
  const ballRef = useRef<THREE.InstancedMesh>(null);

  const { leaves, balls } = useMemo(() => {
    const rnd = seeded(42);
    const h = BASE / 2 + 0.02;
    const span = BASE;
    const leaves: { p: [number, number, number]; r: [number, number, number]; s: number; c: THREE.Color }[] = [];
    const balls: { p: [number, number, number]; s: number; c: THREE.Color }[] = [];
    for (let side = 0; side < 4; side++) {
      const n = 80;
      for (let i = 0; i <= n; i++) {
        const u = -span / 2 + (i / n) * span;
        for (let row = 0; row < 2; row++) {
          const [x, z] = rimPoint(side, u + (rnd() - 0.5) * 0.12, h + (rnd() - 0.5) * 0.12);
          leaves.push({
            p: [x, -0.02 + row * 0.07 + (rnd() - 0.5) * 0.05, z],
            r: [rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI],
            s: 0.1 + rnd() * 0.06,
            c: new THREE.Color(GREENS[Math.floor(rnd() * GREENS.length)]),
          });
        }
        if (i % 4 === 2) {
          const out = h + 0.12;
          const [x, z] = rimPoint(side, u, out);
          balls.push({
            p: [x, -0.04 + (rnd() - 0.5) * 0.06, z],
            s: 0.055 + rnd() * 0.03,
            c: new THREE.Color(ORNAMENTS[Math.floor(rnd() * ORNAMENTS.length)]),
          });
        }
      }
    }
    return { leaves, balls };
  }, []);

  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const lm = leafRef.current;
    if (lm) {
      leaves.forEach((l, i) => {
        o.position.set(...l.p);
        o.rotation.set(...l.r);
        o.scale.setScalar(l.s);
        o.updateMatrix();
        lm.setMatrixAt(i, o.matrix);
        lm.setColorAt(i, l.c);
      });
      lm.instanceMatrix.needsUpdate = true;
      if (lm.instanceColor) lm.instanceColor.needsUpdate = true;
      (lm.material as THREE.Material).needsUpdate = true;
    }
    const bm = ballRef.current;
    if (bm) {
      o.rotation.set(0, 0, 0);
      balls.forEach((b, i) => {
        o.position.set(...b.p);
        o.scale.setScalar(b.s);
        o.updateMatrix();
        bm.setMatrixAt(i, o.matrix);
        bm.setColorAt(i, b.c);
      });
      bm.instanceMatrix.needsUpdate = true;
      if (bm.instanceColor) bm.instanceColor.needsUpdate = true;
      (bm.material as THREE.Material).needsUpdate = true;
    }
  }, [leaves, balls]);

  return (
    <group>
      <instancedMesh ref={leafRef} args={[undefined, undefined, leaves.length]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial flatShading roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={ballRef} args={[undefined, undefined, balls.length]}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial roughness={0.22} metalness={0.35} />
      </instancedMesh>
    </group>
  );
}

/** Nơ nhung đỏ lớn ở góc bàn */
function Bow({ x, z }: { x: number; z: number }) {
  const angle = Math.atan2(x, z); // quay mặt nơ ra ngoài theo đường chéo
  const red = <meshStandardMaterial color="#c1121f" roughness={0.45} />;
  return (
    <group position={[x, 0.02, z]} rotation={[0, angle, 0]}>
      {/* 2 quai nơ */}
      <mesh position={[-0.27, 0.12, 0]} rotation={[0, 0, 0.45]} scale={[1, 0.62, 0.7]}>
        <torusGeometry args={[0.24, 0.085, 10, 20]} />
        {red}
      </mesh>
      <mesh position={[0.27, 0.12, 0]} rotation={[0, 0, -0.45]} scale={[1, 0.62, 0.7]}>
        <torusGeometry args={[0.24, 0.085, 10, 20]} />
        {red}
      </mesh>
      {/* nút nơ */}
      <mesh position={[0, 0.1, 0.02]} scale={[1, 0.85, 0.8]}>
        <sphereGeometry args={[0.12, 14, 12]} />
        <meshStandardMaterial color="#9b0d18" roughness={0.45} />
      </mesh>
      {/* 2 dải nơ rủ xuống thành bàn */}
      <mesh position={[-0.13, -0.16, 0.06]} rotation={[0.15, 0, 0.32]}>
        <boxGeometry args={[0.13, 0.46, 0.035]} />
        {red}
      </mesh>
      <mesh position={[0.13, -0.16, 0.06]} rotation={[0.15, 0, -0.32]}>
        <boxGeometry args={[0.13, 0.46, 0.035]} />
        {red}
      </mesh>
      {/* chuông vàng nhỏ */}
      <mesh position={[0, -0.02, 0.12]}>
        <sphereGeometry args={[0.065, 12, 10]} />
        <meshStandardMaterial color="#f5b301" metalness={0.6} roughness={0.25} />
      </mesh>
    </group>
  );
}

/** Quả châu lớn treo lủng lẳng dưới 2 cạnh trước của bàn cờ */
const HANGING: { side: 0 | 2; u: number; len: number; r: number; color: string }[] = [
  { side: 0, u: -5.2, len: 0.55, r: 0.34, color: '#dc2626' },
  { side: 0, u: -2.4, len: 0.9, r: 0.42, color: '#f5b301' },
  { side: 0, u: 0.8, len: 0.6, r: 0.3, color: '#2563eb' },
  { side: 0, u: 4.0, len: 1.0, r: 0.38, color: '#dc2626' },
  { side: 2, u: -5.2, len: 0.85, r: 0.38, color: '#16a34a' },
  { side: 2, u: -2.0, len: 0.5, r: 0.3, color: '#dc2626' },
  { side: 2, u: 1.2, len: 1.0, r: 0.42, color: '#e5e7eb' },
  { side: 2, u: 4.4, len: 0.6, r: 0.34, color: '#f5b301' },
];

function HangingOrnaments() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    refs.current.forEach((g, i) => {
      if (!g) return;
      const sw = Math.sin(t * (0.9 + (i % 3) * 0.2) + i * 1.7) * 0.07;
      // đung đưa vuông góc với cạnh bàn
      if (HANGING[i].side === 0) g.rotation.x = sw;
      else g.rotation.z = sw;
    });
  });

  const h = BASE / 2 - 0.25;
  return (
    <group>
      {HANGING.map((o, i) => {
        const [x, z] = rimPoint(o.side, o.u, h);
        return (
          <group key={i} position={[x, -0.37, z]} ref={(el) => (refs.current[i] = el)}>
            {/* dây treo */}
            <mesh position={[0, -o.len / 2, 0]}>
              <cylinderGeometry args={[0.012, 0.012, o.len, 4]} />
              <meshBasicMaterial color="#f5d27a" />
            </mesh>
            {/* nắp vàng */}
            <mesh position={[0, -o.len - 0.04, 0]}>
              <cylinderGeometry args={[0.075, 0.09, 0.1, 10]} />
              <meshStandardMaterial color="#f5b301" metalness={0.7} roughness={0.25} />
            </mesh>
            {/* quả châu bóng */}
            <mesh position={[0, -o.len - 0.07 - o.r, 0]}>
              <sphereGeometry args={[o.r, 24, 18]} />
              <meshPhysicalMaterial color={o.color} roughness={0.15} metalness={0.25} clearcoat={1} clearcoatRoughness={0.1} />
            </mesh>
            {/* vệt sáng trên quả châu */}
            <mesh position={[o.r * 0.38, -o.len - 0.07 - o.r * 0.62, o.r * 0.6]}>
              <sphereGeometry args={[o.r * 0.16, 10, 8]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Ánh sao vàng lấp lánh bay lơ lửng quanh bàn cờ */
function GoldenGlints() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const glints = useMemo(() => {
    const rnd = seeded(99);
    return Array.from({ length: 36 }).map(() => {
      const a = rnd() * Math.PI * 2;
      const r = 8.2 + rnd() * 3.2;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        y: 0.2 + rnd() * 3.2,
        s: 0.05 + rnd() * 0.06,
        phase: rnd() * Math.PI * 2,
        speed: 1 + rnd() * 1.6,
      };
    });
  }, []);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.getElapsedTime();
    glints.forEach((g, i) => {
      const pulse = Math.max(0, Math.sin(t * g.speed + g.phase));
      o.position.set(g.x, g.y + Math.sin(t * 0.4 + g.phase) * 0.25, g.z);
      o.rotation.set(0, t * 0.8 + g.phase, Math.PI / 4);
      o.scale.set(g.s * pulse, g.s * 2.2 * pulse, g.s * pulse);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, glints.length]} frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#ffe08a" toneMapped={false} />
    </instancedMesh>
  );
}

/**
 * Trang trí Noel quanh bàn cờ: quầng sáng băng mờ dưới bàn, tuyết phủ mép, vòng lá thông,
 * nơ đỏ 4 góc, dây đèn nháy, quả châu treo và ánh sao lấp lánh.
 * (Bông tuyết 5 cánh rơi được vẽ ở lớp 2D phía trên — xem SnowflakeOverlay.)
 */
export function FestivalBackdrop() {
  const c = BASE / 2 + 0.05;
  return (
    <group>
      <FrostHalo />
      <PineGarland />
      <SnowRim />
      <FairyLights />
      <Bow x={c} z={c} />
      <Bow x={-c} z={c} />
      <Bow x={c} z={-c} />
      <Bow x={-c} z={-c} />
      <HangingOrnaments />
      <GoldenGlints />
    </group>
  );
}
