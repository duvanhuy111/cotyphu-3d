import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';

interface Dice3DProps {
  lastDice: number[] | null;
  rollSeq: number;
}

// Góc xoay [rx, ry, rz] để mặt tương ứng (1..6) hướng thẳng lên trên (+Y)
const FACE_ROTATIONS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],                // +Y là mặt 1
  6: [Math.PI, 0, 0],          // -Y là mặt 6
  2: [-Math.PI / 2, 0, 0],     // +Z là mặt 2
  5: [Math.PI / 2, 0, 0],      // -Z là mặt 5
  3: [0, 0, Math.PI / 2],      // +X là mặt 3
  4: [0, 0, -Math.PI / 2],     // -X là mặt 4
};

// Thứ tự 6 mặt của BoxGeometry trong Three.js: [+X, -X, +Y, -Y, +Z, -Z]
const BOX_FACE_VALUES = [3, 4, 1, 6, 2, 5] as const;

const PIP_LAYOUTS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
};

function createDieFaceTexture(faceValue: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Nền trắng kem sáng mịn
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Viền bo nhẹ cho khối xúc xắc sắc nét
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, size - 14, size - 14);

  // Vẽ chấm phẳng sắc nét (mặt 1 chấm đỏ lớn đặc trưng)
  const isRed = faceValue === 1 || faceValue === 4;
  const radius = faceValue === 1 ? 34 : 23;
  ctx.fillStyle = isRed ? '#dc2626' : '#1e293b';

  for (const [px, py] of PIP_LAYOUTS[faceValue]) {
    ctx.beginPath();
    ctx.arc(px * size, py * size, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function SingleFlatDie({
  value,
  basePos,
  rollSeq,
  spinDir,
  materials,
}: {
  value: number;
  basePos: [number, number, number];
  rollSeq: number;
  spinDir: number;
  materials: THREE.MeshStandardMaterial[];
}) {
  const ref = useRef<THREE.Mesh>(null);
  const animRef = useRef(1);
  const targetRotRef = useRef(new THREE.Euler(...(FACE_ROTATIONS[value] ?? [0, 0, 0])));

  useEffect(() => {
    const [rx, ry, rz] = FACE_ROTATIONS[value] ?? [0, 0, 0];
    targetRotRef.current.set(rx, ry, rz);
    if (rollSeq > 0) {
      animRef.current = 0;
    } else if (ref.current) {
      ref.current.rotation.copy(targetRotRef.current);
    }
  }, [value, rollSeq]);

  useFrame((_, delta) => {
    if (!ref.current) return;
    if (animRef.current < 1) {
      animRef.current = Math.min(1, animRef.current + delta * 1.55);
      const t = animRef.current;
      const ease = 1 - Math.pow(1 - t, 3);

      // Nảy lên rồi đáp xuống mặt bàn
      const bounce = Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t) * 1.65;
      ref.current.position.set(basePos[0], basePos[1] + bounce, basePos[2]);

      // Xoay mượt rồi dừng đúng mặt server gửi
      const extraSpin = (1 - ease) * Math.PI * 4 * spinDir;
      ref.current.rotation.set(
        targetRotRef.current.x + extraSpin,
        targetRotRef.current.y + extraSpin * 0.75,
        targetRotRef.current.z + extraSpin * 0.5
      );
    } else {
      ref.current.position.set(basePos[0], basePos[1], basePos[2]);
      ref.current.rotation.copy(targetRotRef.current);
    }
  });

  return (
    <mesh ref={ref} position={basePos} material={materials} castShadow receiveShadow>
      <boxGeometry args={[0.66, 0.66, 0.66]} />
    </mesh>
  );
}

export function Dice3D({ lastDice, rollSeq }: Dice3DProps) {
  const d1 = lastDice?.[0] ?? 1;
  const d2 = lastDice?.[1] ?? 6;
  const total = d1 + d2;
  const isDouble = d1 === d2;
  const [showTotalBadge, setShowTotalBadge] = useState(false);

  const materials = useMemo(
    () =>
      BOX_FACE_VALUES.map(
        (v) =>
          new THREE.MeshStandardMaterial({
            map: createDieFaceTexture(v),
            roughness: 0.28,
            metalness: 0.04,
          })
      ),
    []
  );

  useEffect(() => {
    return () => {
      materials.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
    };
  }, [materials]);

  // Hiện ô số tổng bo góc viền xanh dương ngay sau khi xúc xắc đáp xuống (giống Business Tour!)
  useEffect(() => {
    if (rollSeq <= 0 || !lastDice) return;
    setShowTotalBadge(false);
    const showTimer = window.setTimeout(() => setShowTotalBadge(true), 550);
    const hideTimer = window.setTimeout(() => setShowTotalBadge(false), 3100);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [rollSeq, lastDice]);

  return (
    <group>
      <SingleFlatDie value={d1} basePos={[-0.58, 0.48, 0.35]} rollSeq={rollSeq} spinDir={1} materials={materials} />
      <SingleFlatDie value={d2} basePos={[0.58, 0.48, 0.62]} rollSeq={rollSeq} spinDir={-1} materials={materials} />

      {/* Khung số tổng kiểu Business Tour [ 6 ] viền xanh dương nổi bật */}
      {showTotalBadge && (
        <Html position={[0, 1.85, 0.48]} center style={{ pointerEvents: 'none' }}>
          <div className="flex flex-col items-center gap-1 animate-bounce" style={{ animationDuration: '0.6s', animationIterationCount: 2 }}>
            <div className="w-14 h-14 sm:w-16 sm:h-16 bg-white rounded-2xl border-[4px] border-sky-400 shadow-2xl shadow-sky-400/50 flex items-center justify-center">
              <span className="text-3xl sm:text-4xl font-black text-slate-800 leading-none">{total}</span>
            </div>
            {isDouble && (
              <span className="bg-amber-400 text-slate-950 font-black text-[11px] px-2.5 py-0.5 rounded-full border-2 border-white shadow">
                ĐÔI!
              </span>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}
