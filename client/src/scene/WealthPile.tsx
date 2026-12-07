import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { PlayerDto } from '../types/game';
import { formatMoney } from '../types/game';

interface WealthPileProps {
  player: PlayerDto;
  slotIndex: number; // 0: Trên-Trái, 1: Trên-Phải, 2: Dưới-Trái, 3: Dưới-Phải
}

// 4 vị trí ngoài 4 cạnh bàn cờ, khớp góc nhìn Isometric 45° với 4 góc màn hình
const PILE_LAYOUT: { pos: [number, number, number]; rotY: number }[] = [
  { pos: [-7.85, -0.1, -0.4], rotY: Math.PI / 2 },  // P1: Trên-Trái
  { pos: [0.4, -0.1, -7.85], rotY: 0 },             // P2: Trên-Phải
  { pos: [-0.4, -0.1, 7.85], rotY: Math.PI },       // P3: Dưới-Trái
  { pos: [7.85, -0.1, 0.4], rotY: -Math.PI / 2 },   // P4: Dưới-Phải
];

function CashStack({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Xấp tiền xanh */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.12, 0.46]} />
        <meshStandardMaterial color="#4ade80" roughness={0.45} />
      </mesh>
      {/* Đai buộc trắng */}
      <mesh position={[0, 0.005, 0]}>
        <boxGeometry args={[0.24, 0.125, 0.475]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} />
      </mesh>
    </group>
  );
}

function MetalBar({ position, kind }: { position: [number, number, number]; kind: 'silver' | 'gold' }) {
  const color = kind === 'gold' ? '#fbbf24' : '#cbd5e1';
  const emissive = kind === 'gold' ? '#d97706' : '#64748b';
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={[0.82, 0.2, 0.38]} />
      <meshStandardMaterial
        color={color}
        metalness={0.78}
        roughness={0.22}
        emissive={emissive}
        emissiveIntensity={0.12}
      />
    </mesh>
  );
}

export function WealthPile({ player, slotIndex }: WealthPileProps) {
  const layout = PILE_LAYOUT[slotIndex % PILE_LAYOUT.length];
  const groupRef = useRef<THREE.Group>(null);
  const prevMoneyRef = useRef(player.moneyMillion);
  const pulseRef = useRef(0);
  const [deltaPopup, setDeltaPopup] = useState<{ amount: number; key: number } | null>(null);

  useEffect(() => {
    const diff = player.moneyMillion - prevMoneyRef.current;
    if (diff !== 0) {
      pulseRef.current = 1;
      setDeltaPopup({ amount: diff, key: Date.now() });
      const timer = window.setTimeout(() => setDeltaPopup(null), 1800);
      prevMoneyRef.current = player.moneyMillion;
      return () => window.clearTimeout(timer);
    }
  }, [player.moneyMillion]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (pulseRef.current > 0) {
      pulseRef.current = Math.max(0, pulseRef.current - delta * 2.8);
      const s = 1 + Math.sin(pulseRef.current * Math.PI) * 0.16;
      groupRef.current.scale.set(s, s, s);
    } else {
      groupRef.current.scale.set(1, 1, 1);
    }
  });

  // Quy đổi chính xác theo số dư thực:
  // 1 Thỏi vàng = 10 Tỷ | 1 Thỏi bạc = 5 Tỷ | 1 Xấp tiền xanh = 500 Triệu
  const money = Math.max(0, player.moneyMillion);
  const goldCount = Math.min(8, Math.floor(money / 10_000));
  const afterGold = money - goldCount * 10_000;
  const silverCount = Math.min(4, Math.floor(afterGold / 5_000));
  const afterSilver = afterGold - silverCount * 5_000;
  const cashCount = Math.min(10, Math.ceil(afterSilver / 500));

  return (
    <group ref={groupRef} position={layout.pos} rotation={[0, layout.rotY, 0]}>
      {/* Đế mờ màu người chơi để biết cụm tiền của ai */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <boxGeometry args={[2.9, 0.06, 1.35]} />
        <meshStandardMaterial color={player.color} transparent opacity={0.28} roughness={0.6} />
      </mesh>

      {/* Cột 1: Xấp tiền xanh (500 Tr / xấp) */}
      {Array.from({ length: cashCount }).map((_, idx) => {
        const col = idx >= 5 ? 1 : 0;
        const row = idx % 5;
        return (
          <CashStack
            key={`cash-${idx}`}
            position={[-0.85, 0.08 + row * 0.125, col === 0 ? -0.26 : 0.26]}
          />
        );
      })}

      {/* Cột 2: Thỏi bạc (5 Tỷ / thỏi) */}
      {Array.from({ length: silverCount }).map((_, idx) => (
        <MetalBar
          key={`silver-${idx}`}
          kind="silver"
          position={[0.12, 0.12 + idx * 0.21, idx % 2 === 0 ? -0.12 : 0.12]}
        />
      ))}

      {/* Cột 3: Thỏi vàng (10 Tỷ / thỏi) */}
      {Array.from({ length: goldCount }).map((_, idx) => {
        const tier = Math.floor(idx / 2);
        const side = idx % 2 === 0 ? -0.22 : 0.22;
        return (
          <MetalBar
            key={`gold-${idx}`}
            kind="gold"
            position={[1.02, 0.12 + tier * 0.21, side]}
          />
        );
      })}

      {/* Chữ nổi +/- khi tiền thay đổi */}
      {deltaPopup && (
        <Html position={[0, 1.4, 0]} center style={{ pointerEvents: 'none' }}>
          <div
            key={deltaPopup.key}
            className={`px-2.5 py-1 rounded-full font-black text-xs whitespace-nowrap shadow-lg border-2 border-white animate-bounce ${
              deltaPopup.amount > 0 ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
            }`}
          >
            {deltaPopup.amount > 0 ? `+${formatMoney(deltaPopup.amount)}` : `-${formatMoney(Math.abs(deltaPopup.amount))}`}
          </div>
        </Html>
      )}
    </group>
  );
}
