import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Html, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { getCharacterForSlot, TILE_MAP } from '../data/boardTiles';
import { soundService } from '../services/soundService';
import type { PlayerDto } from '../types/game';
import { getPawnSlotOffset, getTileWorldPos } from './boardCoords';
import { triggerTileBounce } from './tileImpact';

interface TokenMeshProps {
  player: PlayerDto;
  playerOrderIndex: number;
  slotIndex: number;
  totalOnTile: number;
  isActiveTurn: boolean;
  phase: string;
}

const TOTAL_TILES = 32;

function buildStepQueue(from: number, to: number): number[] {
  if (from === to) return [];
  const forwardSteps = (to - from + TOTAL_TILES) % TOTAL_TILES;
  if (forwardSteps > 0 && forwardSteps <= 12) {
    const steps: number[] = [];
    for (let i = 1; i <= forwardSteps; i++) {
      steps.push(((from - 1 + i) % TOTAL_TILES) + 1);
    }
    return steps;
  }
  return [to];
}

function getBubbleText(phase: string, position: number, inJail: boolean): string | null {
  const tileName = TILE_MAP[position]?.name ?? '';
  switch (phase) {
    case 'WaitRoll':
      return inJail ? 'Đang tìm cách thoát tù...' : 'Đến lượt tung xúc xắc!';
    case 'WaitBuy':
      return `Đang cân nhắc mua ${tileName}...`;
    case 'WaitUpgrade':
      return `Có nên xây thêm tầng ${tileName}?`;
    case 'WaitBus':
      return 'Đang chọn điểm đến Bến xe...';
    case 'WaitCardPick':
      return 'Đang chọn thẻ bài...';
    case 'PayDebt':
      return 'Đang gom tiền trả nợ...';
    case 'PostAction':
      return 'Đang hoàn tất lượt...';
    default:
      return null;
  }
}

function ChibiSprite({ imageUrl }: { imageUrl: string }) {
  const tex = useTexture(imageUrl);
  const configured = useMemo(() => {
    const t = tex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [tex]);

  return (
    <Billboard position={[0, 0.72, 0]} follow lockX={false} lockY={false} lockZ={false}>
      <mesh>
        <planeGeometry args={[1.28, 1.28]} />
        <meshBasicMaterial map={configured} transparent alphaTest={0.08} side={THREE.DoubleSide} />
      </mesh>
    </Billboard>
  );
}

export function TokenMesh({
  player,
  playerOrderIndex,
  slotIndex,
  totalOnTile,
  isActiveTurn,
  phase,
}: TokenMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const currentTileRef = useRef(player.position);
  const queueRef = useRef<number[]>([]);
  const hopProgressRef = useRef(1);
  const hopTargetTileRef = useRef(player.position);
  const hopStartRef = useRef(new THREE.Vector3());
  const hopEndRef = useRef(new THREE.Vector3());
  const isLongJumpRef = useRef(false);

  const preset = getCharacterForSlot(playerOrderIndex);
  const bubbleText = isActiveTurn ? getBubbleText(phase, player.position, player.inJail) : null;

  useEffect(() => {
    const [wx, , wz] = getTileWorldPos(player.position);
    const [ox, oz] = getPawnSlotOffset(slotIndex, totalOnTile);
    if (groupRef.current) {
      groupRef.current.position.set(wx + ox, 0.18, wz + oz);
    }
    currentTileRef.current = player.position;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (player.position !== currentTileRef.current) {
      const steps = buildStepQueue(currentTileRef.current, player.position);
      isLongJumpRef.current = steps.length === 1 && Math.abs(player.position - currentTileRef.current) > 1;
      queueRef.current.push(...steps);
      currentTileRef.current = player.position;
    }
  }, [player.position]);

  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return;

    const [ox, oz] = getPawnSlotOffset(slotIndex, totalOnTile);

    if (hopProgressRef.current >= 1 && queueRef.current.length > 0) {
      const nextTile = queueRef.current.shift()!;
      const [nx, , nz] = getTileWorldPos(nextTile);
      hopTargetTileRef.current = nextTile;
      hopStartRef.current.copy(groupRef.current.position);
      hopEndRef.current.set(nx + ox, 0.18, nz + oz);
      hopProgressRef.current = 0;
      soundService.playHop();
    }

    if (hopProgressRef.current < 1) {
      const speed = isLongJumpRef.current ? 2.4 : 6.0;
      hopProgressRef.current = Math.min(1, hopProgressRef.current + delta * speed);
      const t = hopProgressRef.current;

      const x = THREE.MathUtils.lerp(hopStartRef.current.x, hopEndRef.current.x, t);
      const z = THREE.MathUtils.lerp(hopStartRef.current.z, hopEndRef.current.z, t);
      const jumpHeight = isLongJumpRef.current ? 2.0 : 0.65;
      const y = 0.18 + Math.sin(t * Math.PI) * jumpHeight;

      groupRef.current.position.set(x, y, z);

      const stretch = 1 + Math.sin(t * Math.PI) * 0.2;
      const squash = 1 / Math.sqrt(stretch);
      groupRef.current.scale.set(squash, stretch, squash);

      // Ngay khoảnh khắc chân nhân vật đáp xuống ô -> làm ô lún xuống rồi nảy đàn hồi!
      if (t >= 1) {
        triggerTileBounce(hopTargetTileRef.current);
      }
    } else {
      const [wx, , wz] = getTileWorldPos(player.position);
      groupRef.current.position.x = THREE.MathUtils.lerp(groupRef.current.position.x, wx + ox, Math.min(1, delta * 8));
      groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, wz + oz, Math.min(1, delta * 8));

      const idleBob = isActiveTurn ? Math.abs(Math.sin(clock.getElapsedTime() * 4.2)) * 0.14 : 0;
      groupRef.current.position.y = 0.18 + idleBob;
      groupRef.current.scale.set(1, 1, 1);
    }
  });

  if (player.isBankrupt) return null;

  return (
    <group ref={groupRef}>
      {/* Đế tròn bóng + vòng sáng màu nhân vật */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[isActiveTurn ? 0.36 : 0.28, 20]} />
        <meshStandardMaterial
          color={preset.color}
          emissive={isActiveTurn ? preset.color : '#000000'}
          emissiveIntensity={isActiveTurn ? 0.75 : 0}
        />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.28, 0.35, 20]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>

      {/* Nhân vật Chibi hoạt hình 2.5D dựng đứng (luôn quay mặt về camera) */}
      <Suspense fallback={null}>
        <ChibiSprite imageUrl={preset.image} />
      </Suspense>

      {/* Song sắt mini chụp quanh nhân vật khi đang ở trong tù (Ô 09) */}
      {player.inJail && (
        <group position={[0, 0.55, 0]}>
          {[0, 1, 2, 3].map((i) => {
            const angle = (i * Math.PI) / 2 + Math.PI / 4;
            return (
              <mesh key={i} position={[Math.cos(angle) * 0.34, 0, Math.sin(angle) * 0.34]}>
                <cylinderGeometry args={[0.02, 0.02, 1.05, 6]} />
                <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.25} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Bong bóng thoại trắng kiểu Business Tour trên đầu nhân vật đang tới lượt */}
      {bubbleText && (
        <Html position={[0, 1.72, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="relative bg-white text-slate-800 px-3 py-1.5 rounded-2xl shadow-xl border border-slate-200 text-[11px] font-bold whitespace-nowrap">
            {bubbleText}
            <div className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-3 h-3 bg-white border-r border-b border-slate-200 rotate-45" />
          </div>
        </Html>
      )}

      {/* Khiên bảo vệ nếu có */}
      {player.feeShields > 0 && (
        <Html position={[0.48, 1.05, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="bg-amber-400 text-slate-950 rounded-full w-6 h-6 flex items-center justify-center text-xs shadow-lg border-2 border-white">
            🛡️
          </div>
        </Html>
      )}
    </group>
  );
}
