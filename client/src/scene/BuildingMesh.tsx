import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface BuildingMeshProps {
  type: 'City' | 'Resort';
  floors: number;
  ownerColor: string;
  mortgaged: boolean;
  position: [number, number, number];
  rotationY?: number;
}

export function BuildingMesh({
  type,
  floors,
  ownerColor,
  mortgaged,
  position,
  rotationY = 0,
}: BuildingMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const flagRef = useRef<THREE.Mesh>(null);
  const scaleRef = useRef(0.15);

  useFrame(({ clock }, delta) => {
    if (groupRef.current) {
      scaleRef.current = THREE.MathUtils.lerp(scaleRef.current, 1, Math.min(1, delta * 10));
      groupRef.current.scale.setScalar(scaleRef.current);
    }
    if (flagRef.current) {
      flagRef.current.rotation.y = Math.sin(clock.getElapsedTime() * 5.5) * 0.25;
    }
  });

  const roofColor = mortgaged ? '#94a3b8' : ownerColor;
  const wallColor = mortgaged ? '#cbd5e1' : '#ffffff';
  const windowColor = mortgaged ? '#64748b' : '#38bdf8';

  // KHU NGHỈ DƯỠNG (Sầm Sơn, Vũng Tàu, Phú Quốc): Đảo cát + nước biển + cây dừa + dù biển
  if (type === 'Resort') {
    return (
      <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
        {/* Vòng nước biển xanh */}
        <mesh position={[0, 0.015, 0]} receiveShadow>
          <cylinderGeometry args={[0.38, 0.4, 0.03, 14]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.25} />
        </mesh>
        {/* Đảo cát vàng */}
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[0.28, 0.32, 0.05, 12]} />
          <meshStandardMaterial color="#fde68a" roughness={0.8} />
        </mesh>
        {/* Thân cây dừa hơi nghiêng */}
        <group position={[-0.1, 0.06, -0.04]} rotation={[0.1, 0, 0.22]}>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.025, 0.04, 0.4, 7]} />
            <meshStandardMaterial color="#92400e" roughness={0.85} />
          </mesh>
          {/* Tán lá dừa 4 nhánh */}
          {[0, 1, 2, 3].map((i) => (
            <mesh
              key={i}
              position={[Math.cos((i * Math.PI) / 2) * 0.11, 0.4, Math.sin((i * Math.PI) / 2) * 0.11]}
              rotation={[0.35 * Math.sin((i * Math.PI) / 2), (i * Math.PI) / 2, -0.35]}
              castShadow
            >
              <boxGeometry args={[0.22, 0.025, 0.08]} />
              <meshStandardMaterial color="#22c55e" roughness={0.6} />
            </mesh>
          ))}
        </group>
        {/* Dù bãi biển theo màu chủ sở hữu */}
        <group position={[0.11, 0.06, 0.08]}>
          <mesh position={[0, 0.15, 0]} castShadow>
            <cylinderGeometry args={[0.015, 0.018, 0.3, 6]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0, 0.3, 0]} castShadow>
            <coneGeometry args={[0.17, 0.1, 8]} />
            <meshStandardMaterial color={roofColor} roughness={0.35} />
          </mesh>
        </group>
      </group>
    );
  }

  const level = Math.max(1, Math.min(4, floors));

  // TẦNG 1: BIỆT THỰ MINI (mái chữ A màu chủ sở hữu + cửa gỗ + bồn cây)
  if (level === 1) {
    return (
      <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
        <mesh position={[0, 0.13, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.26, 0.36]} />
          <meshStandardMaterial color={wallColor} roughness={0.4} />
        </mesh>
        {/* Mái chóp màu chủ đất */}
        <mesh position={[0, 0.35, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[0.35, 0.2, 4]} />
          <meshStandardMaterial color={roofColor} roughness={0.35} />
        </mesh>
        {/* Cửa chính gỗ */}
        <mesh position={[0, 0.08, 0.183]}>
          <boxGeometry args={[0.1, 0.14, 0.01]} />
          <meshStandardMaterial color="#b45309" />
        </mesh>
        {/* Cửa sổ 2 bên */}
        <mesh position={[-0.13, 0.14, 0.183]}>
          <boxGeometry args={[0.08, 0.08, 0.01]} />
          <meshStandardMaterial color={windowColor} />
        </mesh>
        <mesh position={[0.13, 0.14, 0.183]}>
          <boxGeometry args={[0.08, 0.08, 0.01]} />
          <meshStandardMaterial color={windowColor} />
        </mesh>
        {/* Bồn cây xanh nhỏ */}
        <mesh position={[-0.24, 0.05, 0.1]} castShadow>
          <sphereGeometry args={[0.06, 8, 8]} />
          <meshStandardMaterial color="#22c55e" />
        </mesh>
      </group>
    );
  }

  // TẦNG 2: NHÀ PHỐ 2 TẦNG CÓ BAN CÔNG
  if (level === 2) {
    return (
      <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
        <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.48, 0.48, 0.38]} />
          <meshStandardMaterial color={wallColor} roughness={0.35} />
        </mesh>
        {/* Ban công tầng 2 */}
        <mesh position={[0, 0.25, 0.22]} castShadow>
          <boxGeometry args={[0.38, 0.06, 0.09]} />
          <meshStandardMaterial color={roofColor} />
        </mesh>
        {/* Mái dốc hiện đại */}
        <mesh position={[0, 0.54, 0]} castShadow>
          <boxGeometry args={[0.53, 0.12, 0.43]} />
          <meshStandardMaterial color={roofColor} roughness={0.3} />
        </mesh>
        {/* 2 dãy cửa sổ xanh */}
        {[0.12, 0.36].map((y, row) =>
          [-0.14, 0, 0.14].map((x, col) => (
            <mesh key={`${row}-${col}`} position={[x, y, 0.193]}>
              <boxGeometry args={[0.09, 0.1, 0.01]} />
              <meshStandardMaterial color={windowColor} />
            </mesh>
          ))
        )}
      </group>
    );
  }

  // TẦNG 3: CAO ỐC HIỆN ĐẠI NHIỀU TẦNG CỬA KÍNH
  if (level === 3) {
    return (
      <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
        <mesh position={[0, 0.37, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.48, 0.74, 0.42]} />
          <meshStandardMaterial color={wallColor} roughness={0.3} />
        </mesh>
        {/* Gờ mái màu chủ đất */}
        <mesh position={[0, 0.77, 0]} castShadow>
          <boxGeometry args={[0.52, 0.08, 0.46]} />
          <meshStandardMaterial color={roofColor} roughness={0.3} />
        </mesh>
        {/* Tum sân thượng */}
        <mesh position={[0, 0.85, -0.04]} castShadow>
          <boxGeometry args={[0.24, 0.1, 0.22]} />
          <meshStandardMaterial color={roofColor} />
        </mesh>
        {/* Dải kính xanh 3 tầng mặt trước & sau */}
        {[0.16, 0.38, 0.6].map((y, i) => (
          <group key={i}>
            <mesh position={[0, y, 0.213]}>
              <boxGeometry args={[0.38, 0.11, 0.01]} />
              <meshStandardMaterial color={windowColor} roughness={0.15} metalness={0.2} />
            </mesh>
            <mesh position={[0, y, -0.213]}>
              <boxGeometry args={[0.38, 0.11, 0.01]} />
              <meshStandardMaterial color={windowColor} roughness={0.15} metalness={0.2} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  // TẦNG 4: KHÁCH SẠN VIP 2 CÁNH + CỜ BAY TRÊN NÓC (Business Tour Hotel style!)
  return (
    <group ref={groupRef} position={position} rotation={[0, rotationY, 0]}>
      {/* Thân chính cao nhất */}
      <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.36, 0.96, 0.42]} />
        <meshStandardMaterial color={wallColor} roughness={0.28} />
      </mesh>
      {/* 2 cánh khách sạn trái & phải */}
      <mesh position={[-0.24, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.18, 0.6, 0.36]} />
        <meshStandardMaterial color={wallColor} roughness={0.3} />
      </mesh>
      <mesh position={[0.24, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.18, 0.6, 0.36]} />
        <meshStandardMaterial color={wallColor} roughness={0.3} />
      </mesh>
      {/* Mái màu chủ sở hữu cho 3 khối */}
      <mesh position={[0, 0.99, 0]} castShadow>
        <boxGeometry args={[0.42, 0.08, 0.46]} />
        <meshStandardMaterial color={roofColor} roughness={0.25} />
      </mesh>
      <mesh position={[-0.24, 0.62, 0]} castShadow>
        <boxGeometry args={[0.2, 0.06, 0.38]} />
        <meshStandardMaterial color={roofColor} />
      </mesh>
      <mesh position={[0.24, 0.62, 0]} castShadow>
        <boxGeometry args={[0.2, 0.06, 0.38]} />
        <meshStandardMaterial color={roofColor} />
      </mesh>
      {/* Sảnh vòm vàng phía trước */}
      <mesh position={[0, 0.1, 0.22]} castShadow>
        <boxGeometry args={[0.18, 0.18, 0.06]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.5} roughness={0.25} />
      </mesh>
      {/* 4 tầng cửa kính sáng */}
      {[0.3, 0.5, 0.7, 0.86].map((y, i) => (
        <mesh key={i} position={[0, y, 0.213]}>
          <boxGeometry args={[0.28, 0.1, 0.01]} />
          <meshStandardMaterial color={windowColor} emissive="#7dd3fc" emissiveIntensity={mortgaged ? 0 : 0.25} />
        </mesh>
      ))}
      {/* Cột cờ & lá cờ bay phấp phới trên nóc */}
      <mesh position={[0, 1.24, 0]} castShadow>
        <cylinderGeometry args={[0.015, 0.018, 0.44, 6]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.2} />
      </mesh>
      <mesh ref={flagRef} position={[0.15, 1.36, 0]} castShadow>
        <boxGeometry args={[0.3, 0.16, 0.025]} />
        <meshStandardMaterial color={roofColor} emissive={roofColor} emissiveIntensity={0.2} />
      </mesh>
    </group>
  );
}
