import { useEffect, useState } from 'react';
import { Text } from '@react-three/drei';
import { getTileWorldPos } from './boardCoords';

interface CornerLandmarksProps {
  turnDeadlineUtc: string | null;
}

/**
 * Các mô hình 3D đặc trưng ở 4 ô góc + Bảng đồng hồ đếm ngược 3D dựng đứng giữa bàn (kiểu Business Tour).
 */
export function CornerLandmarks({ turnDeadlineUtc }: CornerLandmarksProps) {
  const [secondsLeft, setSecondsLeft] = useState(45);

  useEffect(() => {
    const update = () => {
      if (!turnDeadlineUtc) {
        setSecondsLeft(45);
        return;
      }
      const diff = Math.max(0, Math.ceil((new Date(turnDeadlineUtc).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [turnDeadlineUtc]);

  const startPos = getTileWorldPos(1);
  const jailPos = getTileWorldPos(9);
  const busPos = getTileWorldPos(17);
  const visitPos = getTileWorldPos(25);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <group>
      {/* 1. BẢNG ĐỒNG HỒ ĐẾM NGƯỢC 3D dựng đứng ở góc trên trong lòng bàn cờ (hướng về camera 45°) */}
      <group position={[-3.35, 0.85, -3.35]} rotation={[0, Math.PI / 4, 0]}>
        {/* 2 chân trụ */}
        <mesh position={[-0.65, -0.45, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.7, 8]} />
          <meshStandardMaterial color="#475569" metalness={0.5} />
        </mesh>
        <mesh position={[0.65, -0.45, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.7, 8]} />
          <meshStandardMaterial color="#475569" metalness={0.5} />
        </mesh>
        {/* Khung bảng điện tử */}
        <mesh castShadow>
          <boxGeometry args={[2.0, 0.78, 0.16]} />
          <meshStandardMaterial color="#1e293b" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.085]}>
          <planeGeometry args={[1.82, 0.62]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <Text
          position={[0, 0.02, 0.095]}
          fontSize={0.42}
          color={secondsLeft <= 10 ? '#f87171' : '#f8fafc'}
          anchorX="center"
          anchorY="middle"
        >
          {`${mm}:${ss}`}
        </Text>
      </group>

      {/* 2. Ô 01 – XUẤT PHÁT: Biển cổng chào đỏ vàng */}
      <group position={[startPos[0] + 0.42, 0.18, startPos[2] + 0.42]} rotation={[0, Math.PI / 4, 0]}>
        <mesh position={[-0.24, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.5, 8]} />
          <meshStandardMaterial color="#dc2626" />
        </mesh>
        <mesh position={[0.24, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.5, 8]} />
          <meshStandardMaterial color="#dc2626" />
        </mesh>
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.62, 0.16, 0.08]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>
      </group>

      {/* 3. Ô 09 – VÀO TÙ: Khung song sắt nhà tù mini */}
      <group position={[jailPos[0] - 0.35, 0.18, jailPos[2] + 0.35]}>
        <mesh position={[0, 0.52, 0]} castShadow>
          <boxGeometry args={[0.52, 0.08, 0.52]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        {[-0.2, -0.07, 0.07, 0.2].map((offset, i) => (
          <mesh key={i} position={[offset, 0.26, 0.22]} castShadow>
            <cylinderGeometry args={[0.018, 0.018, 0.5, 6]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.2} />
          </mesh>
        ))}
      </group>

      {/* 4. Ô 17 – BẾN XE: Tháp điều hành + Máy bay / Xe du lịch mini (kiểu World Tour) */}
      <group position={[busPos[0] - 0.15, 0.22, busPos[2] - 0.15]} rotation={[0, Math.PI / 4, 0]}>
        {/* Tháp trạm */}
        <mesh position={[-0.28, 0.28, -0.15]} castShadow>
          <cylinderGeometry args={[0.1, 0.14, 0.56, 8]} />
          <meshStandardMaterial color="#e2e8f0" />
        </mesh>
        <mesh position={[-0.28, 0.58, -0.15]} castShadow>
          <cylinderGeometry args={[0.17, 0.12, 0.14, 8]} />
          <meshStandardMaterial color="#38bdf8" />
        </mesh>
        {/* Máy bay mini trắng-xanh */}
        <group position={[0.14, 0.28, 0.12]} rotation={[0, -0.4, 0.08]}>
          <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.08, 0.42, 6, 10]} />
            <meshStandardMaterial color="#ffffff" roughness={0.25} />
          </mesh>
          <mesh position={[0, 0, 0]} castShadow>
            <boxGeometry args={[0.14, 0.025, 0.58]} />
            <meshStandardMaterial color="#0284c7" />
          </mesh>
          <mesh position={[-0.22, 0.08, 0]} castShadow>
            <boxGeometry args={[0.1, 0.14, 0.025]} />
            <meshStandardMaterial color="#dc2626" />
          </mesh>
        </group>
      </group>

      {/* 5. Ô 25 – THĂM TÙ: Hàng rào gỗ + cây dừa nghỉ ngơi */}
      <group position={[visitPos[0] + 0.32, 0.18, visitPos[2] - 0.32]}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.05, 0.44, 7]} />
          <meshStandardMaterial color="#92400e" />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh
            key={i}
            position={[Math.cos((i * Math.PI) / 2) * 0.14, 0.44, Math.sin((i * Math.PI) / 2) * 0.14]}
            rotation={[0.25, (i * Math.PI) / 2, -0.3]}
            castShadow
          >
            <boxGeometry args={[0.26, 0.03, 0.09]} />
            <meshStandardMaterial color="#22c55e" />
          </mesh>
        ))}
      </group>
    </group>
  );
}
