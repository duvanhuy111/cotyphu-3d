import { useEffect, useState } from 'react';
import { Text } from '@react-three/drei';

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

    </group>
  );
}
