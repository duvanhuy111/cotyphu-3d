import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { PlayerDto } from '../types/game';
import { formatMoney } from '../types/game';

interface WealthPileProps {
  player: PlayerDto;
  slotIndex: number; // 0: Trên-Trái, 1: Trên-Phải, 2: Dưới-Trái, 3: Dưới-Phải
}

// 4 vị trí ôm sát 4 cạnh ngoài bàn cờ (gần hơn kiểu ZingPlay để luôn nằm trọn trong khung hình điện thoại!)
export const PILE_LAYOUT: { pos: [number, number, number]; rotY: number }[] = [
  { pos: [-8.25, -0.04, -0.25], rotY: Math.PI / 2 },  // P1: Trên-Trái
  { pos: [0.25, -0.04, -8.25], rotY: 0 },             // P2: Trên-Phải
  { pos: [-0.25, -0.04, 8.25], rotY: Math.PI },       // P3: Dưới-Trái
  { pos: [8.25, -0.04, 0.25], rotY: -Math.PI / 2 },   // P4: Dưới-Phải
];

export function getWealthPileWorldPos(slotIndex: number): [number, number, number] {
  const layout = PILE_LAYOUT[slotIndex % PILE_LAYOUT.length];
  return [layout.pos[0], layout.pos[1] + 0.55, layout.pos[2]];
}

// Vẽ texture mặt trên tờ tiền ngân hàng sắc nét + đai giấy buộc giữa
function createBanknoteTopTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Nền tờ tiền xanh ngọc đậm -> sáng
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#15803d');
  grad.addColorStop(0.5, '#22c55e');
  grad.addColorStop(1, '#166534');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Viền hoa văn tờ tiền
  ctx.strokeStyle = '#dcfce7';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, 236, 108);
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 220, 92);

  // Vòng tròn hoa văn 2 bên
  ctx.fillStyle = 'rgba(220, 252, 231, 0.35)';
  ctx.beginPath();
  ctx.arc(54, 64, 22, 0, Math.PI * 2);
  ctx.arc(202, 64, 22, 0, Math.PI * 2);
  ctx.fill();

  // Số mệnh giá 500
  ctx.fillStyle = '#f0fdf4';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('500', 54, 64);
  ctx.fillText('500', 202, 64);

  // Đai giấy buộc tiền màu kem-vàng ở giữa
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(104, 0, 48, 128);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(106, 0); ctx.lineTo(106, 128);
  ctx.moveTo(150, 0); ctx.lineTo(150, 128);
  ctx.stroke();

  // Biểu tượng ngôi sao vàng trên đai buộc
  ctx.fillStyle = '#d97706';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('★', 128, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Vẽ texture mép xấp tiền có nhiều lớp giấy xếp chồng sắc nét!
function createBanknoteSideTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dcfce7';
  ctx.fillRect(0, 0, 256, 64);

  // Các đường kẻ ngang mô phỏng nhiều tờ tiền xếp chồng
  for (let y = 4; y < 64; y += 8) {
    ctx.fillStyle = y % 16 === 4 ? '#86efac' : '#4ade80';
    ctx.fillRect(0, y, 256, 3);
  }

  // Đai giấy vàng buộc giữa chạy dọc mép
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(104, 0, 48, 64);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(104, 0, 3, 64);
  ctx.fillRect(149, 0, 3, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedBillMaterials: THREE.MeshStandardMaterial[] | null = null;
export function getSharedBillMaterials(): THREE.MeshStandardMaterial[] {
  if (sharedBillMaterials) return sharedBillMaterials;
  const topTex = createBanknoteTopTexture();
  const sideTex = createBanknoteSideTexture();
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.55 });
  const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.45 });
  // BoxGeometry order: +X, -X, +Y (top), -Y (bottom), +Z, -Z
  sharedBillMaterials = [sideMat, sideMat, topMat, topMat, sideMat, sideMat];
  return sharedBillMaterials;
}

// Khối thỏi vàng/bạc vát cạnh hình thang (dáng thỏi bullion thật!)
function createIngotGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.42, 0);
  shape.lineTo(0.42, 0);
  shape.lineTo(0.32, 0.22);
  shape.lineTo(-0.32, 0.22);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

let sharedIngotGeo: THREE.BufferGeometry | null = null;
function getSharedIngotGeo(): THREE.BufferGeometry {
  if (!sharedIngotGeo) sharedIngotGeo = createIngotGeometry();
  return sharedIngotGeo;
}

function MetalIngot({ position, kind }: { position: [number, number, number]; kind: 'silver' | 'gold' }) {
  const geo = useMemo(() => getSharedIngotGeo(), []);
  return (
    <mesh position={position} geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial
        color={kind === 'gold' ? '#fbbf24' : '#e2e8f0'}
        metalness={0.85}
        roughness={0.18}
        emissive={kind === 'gold' ? '#b45309' : '#475569'}
        emissiveIntensity={0.18}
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

  const billMaterials = useMemo(() => getSharedBillMaterials(), []);

  useEffect(() => {
    const diff = player.moneyMillion - prevMoneyRef.current;
    if (diff !== 0) {
      pulseRef.current = 1;
      setDeltaPopup({ amount: diff, key: Date.now() });
      const timer = window.setTimeout(() => setDeltaPopup(null), 1900);
      prevMoneyRef.current = player.moneyMillion;
      return () => window.clearTimeout(timer);
    }
  }, [player.moneyMillion]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (pulseRef.current > 0) {
      pulseRef.current = Math.max(0, pulseRef.current - delta * 2.6);
      const s = 1 + Math.sin(pulseRef.current * Math.PI) * 0.18;
      groupRef.current.scale.set(s, s, s);
    } else {
      groupRef.current.scale.set(1, 1, 1);
    }
  });

  // Đúng logic số dư thực: Thỏi vàng = 10 Tỷ | Thỏi bạc = 5 Tỷ | Xấp tiền xanh = 500 Triệu
  const money = Math.max(0, player.moneyMillion);
  const goldCount = Math.min(8, Math.floor(money / 10_000));
  const afterGold = money - goldCount * 10_000;
  const silverCount = Math.min(4, Math.floor(afterGold / 5_000));
  const afterSilver = afterGold - silverCount * 5_000;
  const cashCount = Math.min(10, Math.ceil(afterSilver / 500));

  return (
    <group ref={groupRef} position={layout.pos} rotation={[0, layout.rotY, 0]}>
      {/* Bệ kính phát sáng nhẹ theo màu người chơi */}
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <boxGeometry args={[2.85, 0.08, 1.35]} />
        <meshStandardMaterial
          color={player.color}
          emissive={player.color}
          emissiveIntensity={0.22}
          transparent
          opacity={0.45}
          roughness={0.35}
        />
      </mesh>

      {/* Cột 1: Xấp tiền xanh vẽ vân thật (500 Tr / xấp) */}
      {Array.from({ length: cashCount }).map((_, idx) => {
        const col = idx >= 5 ? 1 : 0;
        const row = idx % 5;
        return (
          <mesh
            key={`cash-${idx}`}
            position={[-0.82, 0.09 + row * 0.145, col === 0 ? -0.26 : 0.26]}
            material={billMaterials}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.92, 0.14, 0.46]} />
          </mesh>
        );
      })}

      {/* Cột 2: Thỏi bạc vát cạnh hình thang (5 Tỷ / thỏi) */}
      {Array.from({ length: silverCount }).map((_, idx) => (
        <MetalIngot
          key={`silver-${idx}`}
          kind="silver"
          position={[0.14, 0.15 + idx * 0.23, idx % 2 === 0 ? -0.1 : 0.1]}
        />
      ))}

      {/* Cột 3: Thỏi vàng vát cạnh hình thang (10 Tỷ / thỏi) */}
      {Array.from({ length: goldCount }).map((_, idx) => {
        const tier = Math.floor(idx / 2);
        const side = idx % 2 === 0 ? -0.22 : 0.22;
        return (
          <MetalIngot
            key={`gold-${idx}`}
            kind="gold"
            position={[0.98, 0.15 + tier * 0.23, side]}
          />
        );
      })}

      {/* Chữ nổi +/- bay lên khi tiền thay đổi */}
      {deltaPopup && (
        <Html position={[0, 1.45, 0]} center style={{ pointerEvents: 'none' }}>
          <div
            key={deltaPopup.key}
            className={`px-2.5 py-0.5 rounded-full font-black text-xs whitespace-nowrap shadow-xl border-2 border-white animate-bounce ${
              deltaPopup.amount > 0 ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
            }`}
          >
            {deltaPopup.amount > 0 ? `+${formatMoney(deltaPopup.amount)}` : `-${formatMoney(Math.abs(deltaPopup.amount))}`}
          </div>
        </Html>
      )}
    </group>
  );
}
