import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Html, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { getCharacterForSlot, TILE_MAP } from '../data/boardTiles';
import { soundService } from '../services/soundService';
import type { PlayerDto } from '../types/game';
import { getPawnSlotOffset, getTileWorldPos } from './boardCoords';
import { triggerTileBounce } from './tileImpact';
import { reportPawnLanded, reportPawnMoving } from './cameraTracker';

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
      return inJail ? 'Đang thoát tù...' : 'Đổ xúc xắc!';
    case 'WaitBuy':
      return `Mua ${tileName}?`;
    case 'WaitUpgrade':
      return `Nâng tầng ${tileName}?`;
    case 'WaitBus':
      return 'Chọn ô bay...';
    case 'WaitCardPick':
      return 'Đang chọn thẻ...';
    case 'PayDebt':
      return 'Gom tiền trả nợ...';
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
    <Billboard position={[0, 0.84, 0]} follow lockX={false} lockY={false} lockZ={false}>
      <mesh>
        <planeGeometry args={[1.48, 1.48]} />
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
  const diamondRef = useRef<THREE.Mesh>(null);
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
      groupRef.current.position.set(wx + ox, 0.22, wz + oz);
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

    // Xoay viên kim cương chỉ lượt trên đầu nhân vật (kiểu Ảnh 2 ZingPlay!)
    if (diamondRef.current) {
      diamondRef.current.rotation.y = clock.getElapsedTime() * 2.8;
      diamondRef.current.position.y = 1.88 + Math.sin(clock.getElapsedTime() * 4.5) * 0.08;
    }

    const [ox, oz] = getPawnSlotOffset(slotIndex, totalOnTile);

    if (hopProgressRef.current >= 1 && queueRef.current.length > 0) {
      const nextTile = queueRef.current.shift()!;
      const [nx, , nz] = getTileWorldPos(nextTile);
      hopTargetTileRef.current = nextTile;
      hopStartRef.current.copy(groupRef.current.position);
      hopEndRef.current.set(nx + ox, 0.22, nz + oz);
      hopProgressRef.current = 0;
      soundService.playHop();
    }

    if (hopProgressRef.current < 1) {
      const speed = isLongJumpRef.current ? 2.2 : 5.2;
      hopProgressRef.current = Math.min(1, hopProgressRef.current + delta * speed);
      const t = hopProgressRef.current;

      const x = THREE.MathUtils.lerp(hopStartRef.current.x, hopEndRef.current.x, t);
      const z = THREE.MathUtils.lerp(hopStartRef.current.z, hopEndRef.current.z, t);
      const jumpHeight = isLongJumpRef.current ? 2.1 : 0.7;
      const y = 0.22 + Math.sin(t * Math.PI) * jumpHeight;

      groupRef.current.position.set(x, y, z);

      const stretch = 1 + Math.sin(t * Math.PI) * 0.22;
      const squash = 1 / Math.sqrt(stretch);
      groupRef.current.scale.set(squash, stretch, squash);

      // Báo vị trí trực tiếp cho Auto-Follow Camera phóng cận & bám sát nhân vật!
      reportPawnMoving(groupRef.current.position);

      if (t >= 1) {
        triggerTileBounce(hopTargetTileRef.current);
        if (queueRef.current.length === 0) {
          reportPawnLanded(groupRef.current.position);
        }
      }
    } else {
      const [wx, , wz] = getTileWorldPos(player.position);
      groupRef.current.position.x = THREE.MathUtils.lerp(groupRef.current.position.x, wx + ox, Math.min(1, delta * 8));
      groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, wz + oz, Math.min(1, delta * 8));

      const idleBob = isActiveTurn ? Math.abs(Math.sin(clock.getElapsedTime() * 4.0)) * 0.1 : 0;
      groupRef.current.position.y = 0.22 + idleBob;
      groupRef.current.scale.set(1, 1, 1);
    }
  });

  if (player.isBankrupt) return null;

  return (
    <group ref={groupRef}>
      {/* Bóng chân mềm tối giúp nhân vật đứng cực chắc trên mặt ô */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 20]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.42} />
      </mesh>

      {/* Vòng đế phát sáng màu nhân vật */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.28, isActiveTurn ? 0.42 : 0.35, 24]} />
        <meshStandardMaterial
          color={preset.color}
          emissive={preset.color}
          emissiveIntensity={isActiveTurn ? 1.1 : 0.35}
        />
      </mesh>

      {/* Nhân vật Chibi 3D Glossy dựng đứng quay mặt về camera */}
      <Suspense fallback={null}>
        <ChibiSprite imageUrl={preset.image} />
      </Suspense>

      {/* Kim cương 3D xoay trên đỉnh đầu người đang tới lượt (y hệt Ảnh 2 ZingPlay!) */}
      {isActiveTurn && (
        <mesh ref={diamondRef} position={[0, 1.88, 0]} castShadow>
          <octahedronGeometry args={[0.2, 0]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={0.8}
            metalness={0.4}
            roughness={0.15}
          />
        </mesh>
      )}

      {/* Song sắt mini chụp quanh nhân vật khi vào tù */}
      {player.inJail && (
        <group position={[0, 0.62, 0]}>
          {[0, 1, 2, 3].map((i) => {
            const angle = (i * Math.PI) / 2 + Math.PI / 4;
            return (
              <mesh key={i} position={[Math.cos(angle) * 0.36, 0, Math.sin(angle) * 0.36]}>
                <cylinderGeometry args={[0.022, 0.022, 1.18, 6]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Bong bóng thoại nhỏ gọn không che các ô khác */}
      {bubbleText && (
        <Html position={[0, 2.25, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="relative bg-white/95 text-slate-900 px-2 py-0.5 rounded-xl shadow-lg border border-sky-200 text-[10px] font-black whitespace-nowrap">
            {bubbleText}
            <div className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-2 h-2 bg-white border-r border-b border-sky-200 rotate-45" />
          </div>
        </Html>
      )}

      {/* Khiên bảo vệ */}
      {player.feeShields > 0 && (
        <Html position={[0.52, 1.1, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="bg-amber-400 text-slate-950 rounded-full w-5 h-5 flex items-center justify-center text-[10px] shadow-lg border border-white">
            🛡️
          </div>
        </Html>
      )}
    </group>
  );
}
