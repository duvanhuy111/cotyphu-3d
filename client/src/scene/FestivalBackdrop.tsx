import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BOARD_SPAN } from './boardCoords';

const SNOW_COUNT = 110; // thưa, không làm rối mắt
const SNOW_X = 26;
const SNOW_Z = 26;
const SNOW_TOP = 14;
const SNOW_BOTTOM = -6;

/** Tuyết rơi nhẹ (các quả cầu nhỏ trắng) */
function Snowfall() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const flakes = useMemo(
    () =>
      Array.from({ length: SNOW_COUNT }).map(() => ({
        x: (Math.random() - 0.5) * SNOW_X * 2,
        y: SNOW_BOTTOM + Math.random() * (SNOW_TOP - SNOW_BOTTOM),
        z: (Math.random() - 0.5) * SNOW_Z * 2,
        speed: 0.5 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        r: 0.07 + Math.random() * 0.07,
      })),
    [],
  );

  useFrame(({ clock }, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.getElapsedTime();
    const d = Math.min(dt, 0.05);
    flakes.forEach((f, i) => {
      f.y -= f.speed * d;
      if (f.y < SNOW_BOTTOM) f.y = SNOW_TOP;
      dummy.position.set(f.x + Math.sin(t * 0.5 + f.phase) * 0.6, f.y, f.z);
      dummy.scale.setScalar(f.r);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, SNOW_COUNT]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
    </instancedMesh>
  );
}

/** Cây thông Noel nhỏ phủ tuyết + đèn */
function XmasTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.14, 0.18, 0.5, 8]} />
        <meshStandardMaterial color="#5b3a1e" roughness={0.9} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <group key={i} position={[0, 0.75 + i * 0.62, 0]}>
          <mesh>
            <coneGeometry args={[0.95 - i * 0.24, 0.95, 10]} />
            <meshStandardMaterial color="#15803d" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <coneGeometry args={[0.6 - i * 0.16, 0.5, 10]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 2.75, 0]}>
        <sphereGeometry args={[0.13, 10, 10]} />
        <meshBasicMaterial color="#fde047" />
      </mesh>
      {[
        [0.45, 0.9, 0.3, '#ef4444'],
        [-0.4, 1.4, 0.25, '#facc15'],
        [0.15, 1.95, 0.35, '#38bdf8'],
        [-0.2, 0.8, -0.5, '#f472b6'],
      ].map(([x, y, z, c], i) => (
        <mesh key={i} position={[x as number, y as number, z as number]}>
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshBasicMaterial color={c as string} />
        </mesh>
      ))}
    </group>
  );
}

/** Hộp quà */
function Gift({
  position,
  color,
  ribbon,
  size = 0.6,
  rotY = 0,
}: {
  position: [number, number, number];
  color: string;
  ribbon: string;
  size?: number;
  rotY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, size / 2, 0]}>
        <boxGeometry args={[size, size, size]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      <mesh position={[0, size / 2, 0]}>
        <boxGeometry args={[size * 1.02, size * 1.02, size * 0.18]} />
        <meshStandardMaterial color={ribbon} roughness={0.5} />
      </mesh>
      <mesh position={[0, size / 2, 0]}>
        <boxGeometry args={[size * 0.18, size * 1.02, size * 1.02]} />
        <meshStandardMaterial color={ribbon} roughness={0.5} />
      </mesh>
    </group>
  );
}

/**
 * Trang trí Noel quanh bàn cờ: tuyết rơi nhẹ, cây thông và quà ở 4 góc ngoài bàn.
 */
export function FestivalBackdrop() {
  const edge = BOARD_SPAN / 2 + 1.5;
  return (
    <group>
      <Snowfall />

      <XmasTree position={[-edge, -0.35, -edge]} scale={1.1} />
      <XmasTree position={[edge, -0.35, -edge]} scale={0.9} />
      <XmasTree position={[-edge, -0.35, edge]} scale={0.9} />
      <XmasTree position={[edge, -0.35, edge]} scale={1.1} />

      <Gift position={[-edge + 1.1, -0.35, -edge + 0.4]} color="#dc2626" ribbon="#fde047" size={0.6} rotY={0.4} />
      <Gift position={[edge - 1.0, -0.35, -edge + 0.5]} color="#2563eb" ribbon="#f8fafc" size={0.5} rotY={-0.3} />
      <Gift position={[-edge + 1.0, -0.35, edge - 0.5]} color="#16a34a" ribbon="#fecaca" size={0.55} rotY={0.2} />
      <Gift position={[edge - 1.1, -0.35, edge - 0.4]} color="#c026d3" ribbon="#fde047" size={0.6} rotY={-0.5} />
    </group>
  );
}
