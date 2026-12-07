import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

interface BuildingMeshProps {
  type: 'City' | 'Resort';
  floors: number;
  ownerColor: string;
  mortgaged: boolean;
  position: [number, number, number];
  rotationY?: number;
}

/** Mái nhà 2 mái (lăng trụ tam giác), nóc chạy theo trục X, mặt trước là +Z */
function GableRoof({
  width,
  depth,
  height,
  color,
  position,
}: {
  width: number;
  depth: number;
  height: number;
  color: string;
  position: [number, number, number];
}) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-depth / 2, 0);
    shape.lineTo(depth / 2, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    g.translate(0, 0, -width / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }, [width, depth, height]);
  return (
    <mesh geometry={geo} position={position} castShadow>
      <meshStandardMaterial color={color} roughness={0.45} />
    </mesh>
  );
}

/** Lưới cửa sổ phát sáng trên 1 mặt tường (mặt +Z) */
function WindowGrid({
  cols,
  rows,
  width,
  height,
  y0,
  z,
  color,
  glow,
  winW = 0.07,
  winH = 0.08,
}: {
  cols: number;
  rows: number;
  width: number;
  height: number;
  y0: number;
  z: number;
  color: string;
  glow: number;
  winW?: number;
  winH?: number;
}) {
  const items: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = cols === 1 ? 0 : -width / 2 + (c * width) / (cols - 1);
      const y = rows === 1 ? y0 : y0 + (r * height) / (rows - 1);
      items.push([x, y]);
    }
  }
  return (
    <>
      {items.map(([x, y], i) => (
        <mesh key={i} position={[x, y, z]}>
          <planeGeometry args={[winW, winH]} />
          <meshStandardMaterial color={color} emissive="#fde68a" emissiveIntensity={glow} />
        </mesh>
      ))}
    </>
  );
}

function Tree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.03, 0.12, 6]} />
        <meshStandardMaterial color="#92400e" />
      </mesh>
      <mesh position={[0, 0.17, 0]} castShadow>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshStandardMaterial color="#16a34a" roughness={0.6} />
      </mesh>
      <mesh position={[0.03, 0.24, 0.02]} castShadow>
        <sphereGeometry args={[0.06, 10, 10]} />
        <meshStandardMaterial color="#22c55e" roughness={0.6} />
      </mesh>
    </group>
  );
}

function Palm({ position, lean = 0.2 }: { position: [number, number, number]; lean?: number }) {
  return (
    <group position={position} rotation={[0, 0, lean]}>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.035, 0.44, 7]} />
        <meshStandardMaterial color="#a16207" roughness={0.8} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 0.1, 0.44, Math.sin(a) * 0.1]}
            rotation={[0, -a, -0.45]}
            castShadow
          >
            <boxGeometry args={[0.24, 0.018, 0.07]} />
            <meshStandardMaterial color="#22c55e" roughness={0.5} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.43, 0]}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshStandardMaterial color="#78350f" />
      </mesh>
    </group>
  );
}

export function BuildingMesh({ type, floors, ownerColor, mortgaged, position, rotationY = 0 }: BuildingMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const flagRef = useRef<THREE.Mesh>(null);
  const scaleRef = useRef(0.15);

  useFrame(({ clock }, delta) => {
    if (groupRef.current) {
      scaleRef.current = THREE.MathUtils.lerp(scaleRef.current, 1, Math.min(1, delta * 10));
      groupRef.current.scale.setScalar(scaleRef.current * 1.6);
    }
    if (flagRef.current) flagRef.current.rotation.y = Math.sin(clock.getElapsedTime() * 5.5) * 0.3;
  });

  const roof = mortgaged ? '#94a3b8' : ownerColor;
  const roofDark = useMemo(() => `#${new THREE.Color(roof).multiplyScalar(0.7).getHexString()}`, [roof]);
  const wall = mortgaged ? '#cbd5e1' : '#fff7ed';
  const wall2 = mortgaged ? '#cbd5e1' : '#fde7c7';
  const glass = mortgaged ? '#64748b' : '#7dd3fc';
  const glow = mortgaged ? 0 : 0.35;

  // KHU NGHỈ DƯỠNG: hồ bơi + sàn gỗ + 2 cây dừa + dù màu chủ
  if (type === 'Resort') {
    return (
      <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
        <RoundedBox args={[0.72, 0.05, 0.56]} radius={0.02} smoothness={2} position={[0, 0.025, 0]} receiveShadow>
          <meshStandardMaterial color="#d6a26a" roughness={0.7} />
        </RoundedBox>
        <mesh position={[0.06, 0.055, -0.02]}>
          <boxGeometry args={[0.44, 0.02, 0.32]} />
          <meshStandardMaterial color="#22d3ee" emissive="#0891b2" emissiveIntensity={0.35} roughness={0.1} />
        </mesh>
        <Palm position={[-0.26, 0.05, -0.16]} lean={0.18} />
        <Palm position={[-0.22, 0.05, 0.18]} lean={-0.12} />
        <group position={[0.24, 0.05, 0.2]}>
          <mesh position={[0, 0.16, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.32, 6]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0, 0.3, 0]} castShadow>
            <coneGeometry args={[0.18, 0.09, 10]} />
            <meshStandardMaterial color={roof} roughness={0.35} />
          </mesh>
        </group>
        {/* Ghế nằm */}
        <mesh position={[0.08, 0.07, 0.22]} rotation={[0, 0, 0.12]} castShadow>
          <boxGeometry args={[0.18, 0.02, 0.07]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
    );
  }

  const level = Math.max(1, Math.min(4, floors));

  // CẤP 1: Nhà mái ngói nhỏ xinh + ống khói + cây xanh
  if (level === 1) {
    return (
      <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
        <RoundedBox args={[0.46, 0.28, 0.36]} radius={0.02} smoothness={2} position={[0, 0.14, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={wall} roughness={0.5} />
        </RoundedBox>
        <GableRoof width={0.54} depth={0.46} height={0.22} color={roof} position={[0, 0.28, 0]} />
        <mesh position={[0.14, 0.44, -0.06]} castShadow>
          <boxGeometry args={[0.06, 0.12, 0.06]} />
          <meshStandardMaterial color={roofDark} />
        </mesh>
        <mesh position={[0, 0.08, 0.182]}>
          <planeGeometry args={[0.09, 0.15]} />
          <meshStandardMaterial color="#92400e" />
        </mesh>
        <WindowGrid cols={2} rows={1} width={0.28} height={0} y0={0.16} z={0.182} color={glass} glow={glow} winW={0.08} winH={0.08} />
        <Tree position={[-0.3, 0, 0.12]} />
      </group>
    );
  }

  // CẤP 2: Biệt thự 2 tầng có ban công + gara nhỏ
  if (level === 2) {
    return (
      <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
        <RoundedBox args={[0.46, 0.5, 0.4]} radius={0.02} smoothness={2} position={[-0.05, 0.25, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={wall} roughness={0.5} />
        </RoundedBox>
        <GableRoof width={0.54} depth={0.5} height={0.24} color={roof} position={[-0.05, 0.5, 0]} />
        <mesh position={[-0.05, 0.27, 0.23]} castShadow>
          <boxGeometry args={[0.4, 0.035, 0.08]} />
          <meshStandardMaterial color={roofDark} />
        </mesh>
        <WindowGrid cols={3} rows={2} width={0.3} height={0.24} y0={0.13} z={0.202} color={glass} glow={glow} />
        {/* Gara bên cạnh */}
        <RoundedBox args={[0.22, 0.2, 0.32]} radius={0.02} smoothness={2} position={[0.3, 0.1, 0.03]} castShadow receiveShadow>
          <meshStandardMaterial color={wall2} roughness={0.5} />
        </RoundedBox>
        <mesh position={[0.3, 0.215, 0.03]} castShadow>
          <boxGeometry args={[0.25, 0.04, 0.35]} />
          <meshStandardMaterial color={roof} />
        </mesh>
        <Tree position={[0.3, 0.23, -0.05]} scale={0.7} />
      </group>
    );
  }

  // CẤP 3: Toà nhà căn hộ 5 tầng + nhà phụ
  if (level === 3) {
    return (
      <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
        <RoundedBox args={[0.42, 0.86, 0.4]} radius={0.03} smoothness={2} position={[-0.08, 0.43, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={wall} roughness={0.4} />
        </RoundedBox>
        {/* Dải màu chủ dọc góc nhà */}
        <mesh position={[-0.08, 0.43, 0.203]}>
          <planeGeometry args={[0.07, 0.84]} />
          <meshStandardMaterial color={roof} />
        </mesh>
        <WindowGrid cols={4} rows={5} width={0.3} height={0.6} y0={0.14} z={0.204} color={glass} glow={glow} winW={0.055} winH={0.07} />
        <RoundedBox args={[0.46, 0.06, 0.44]} radius={0.02} smoothness={2} position={[-0.08, 0.89, 0]} castShadow>
          <meshStandardMaterial color={roof} />
        </RoundedBox>
        <mesh position={[-0.02, 0.96, -0.06]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.1, 10]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.3} />
        </mesh>
        {/* Nhà phụ thấp */}
        <RoundedBox args={[0.2, 0.26, 0.3]} radius={0.02} smoothness={2} position={[0.27, 0.13, 0.04]} castShadow receiveShadow>
          <meshStandardMaterial color={wall2} />
        </RoundedBox>
        <GableRoof width={0.24} depth={0.34} height={0.14} color={roof} position={[0.27, 0.26, 0.04]} />
      </group>
    );
  }

  // CẤP 4: Khách sạn cao tầng – tháp kính + vương miện màu chủ + cờ bay
  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
      {/* Khối đế */}
      <RoundedBox args={[0.66, 0.26, 0.48]} radius={0.03} smoothness={2} position={[0, 0.13, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={wall2} roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0.12, 0.245]}>
        <planeGeometry args={[0.5, 0.14]} />
        <meshStandardMaterial color={glass} emissive="#fde68a" emissiveIntensity={glow} />
      </mesh>
      {/* Mái sảnh */}
      <mesh position={[0, 0.2, 0.29]} castShadow>
        <boxGeometry args={[0.28, 0.03, 0.12]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.25} />
      </mesh>
      {/* Tháp chính */}
      <RoundedBox args={[0.38, 1.0, 0.34]} radius={0.03} smoothness={2} position={[0, 0.76, -0.02]} castShadow receiveShadow>
        <meshStandardMaterial color={wall} roughness={0.3} />
      </RoundedBox>
      <WindowGrid cols={3} rows={6} width={0.22} height={0.75} y0={0.36} z={0.152} color={glass} glow={glow + 0.1} winW={0.06} winH={0.08} />
      {/* Vương miện mái */}
      <RoundedBox args={[0.44, 0.08, 0.4]} radius={0.02} smoothness={2} position={[0, 1.3, -0.02]} castShadow>
        <meshStandardMaterial color={roof} />
      </RoundedBox>
      <mesh position={[0, 1.42, -0.02]} castShadow>
        <cylinderGeometry args={[0.08, 0.16, 0.16, 4]} />
        <meshStandardMaterial color={roof} roughness={0.3} />
      </mesh>
      {/* Cột cờ + cờ */}
      <mesh position={[0, 1.66, -0.02]} castShadow>
        <cylinderGeometry args={[0.012, 0.014, 0.34, 6]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.7} roughness={0.2} />
      </mesh>
      <mesh ref={flagRef} position={[0.11, 1.76, -0.02]} castShadow>
        <boxGeometry args={[0.2, 0.12, 0.015]} />
        <meshStandardMaterial color={roof} emissive={roof} emissiveIntensity={0.25} />
      </mesh>
    </group>
  );
}
