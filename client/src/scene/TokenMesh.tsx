import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Html, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { getCharacterForPlayer, TILE_MAP } from '../data/boardTiles';
import { soundService } from '../services/soundService';
import type { PlayerDto } from '../types/game';
import { getPawnSlotOffset, getTileWorldPos, TILE_H } from './boardCoords';

const BASE_Y = TILE_H + 0.01;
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

/** Vẽ viền dày quanh hình (giống sticker) bằng canvas: viền màu ngoài + viền trắng trong */
function makeStickerTexture(img: CanvasImageSource & { width: number; height: number }, color: string) {
  const size = 512;
  const pad = 26;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const inner = size - pad * 2;

  const stamp = (radius: number, fill: string) => {
    const layer = document.createElement('canvas');
    layer.width = size;
    layer.height = size;
    const lc = layer.getContext('2d')!;
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      lc.drawImage(img, pad + Math.cos(ang) * radius, pad + Math.sin(ang) * radius, inner, inner);
    }
    lc.globalCompositeOperation = 'source-in';
    lc.fillStyle = fill;
    lc.fillRect(0, 0, size, size);
    ctx.drawImage(layer, 0, 0);
  };

  stamp(20, color);
  stamp(11, '#ffffff');
  ctx.drawImage(img, pad, pad, inner, inner);

  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Nhân vật dạng "standee" đứng thẳng có viền sticker trắng + viền màu người chơi */
function ChibiSprite({ imageUrl, color }: { imageUrl: string; color: string }) {
  const tex = useTexture(imageUrl);
  const sticker = useMemo(
    () => makeStickerTexture(tex.image as HTMLImageElement, color),
    [tex, color]
  );
  // Lớp "thân mica" cùng hình dáng sticker, tô màu đậm của nhân vật -> tạo độ dày 3D
  const edge = useMemo(() => makeSilhouetteTexture(sticker.image as HTMLCanvasElement, color), [sticker, color]);
  useEffect(() => () => sticker.dispose(), [sticker]);
  useEffect(() => () => edge.dispose(), [edge]);

  const SIZE = 1.9;
  // Mép dưới sticker (viền) nằm cách đáy ảnh ~6px/512 -> đặt sao cho đứng ngay trên mặt đế (y = 0.13)
  const centerY = 0.13 + SIZE / 2 - (6 / 512) * SIZE;
  const LAYERS = 7;
  const DEPTH = 0.013;
  return (
    <Billboard position={[0, centerY, 0]} lockX lockZ>
      {/* Độ dày tấm standee: nhiều lớp xếp lùi về sau */}
      {Array.from({ length: LAYERS }).map((_, i) => (
        <mesh key={i} position={[0, 0, -(i + 1) * DEPTH]} renderOrder={1}>
          <planeGeometry args={[SIZE, SIZE]} />
          <meshBasicMaterial map={edge} transparent alphaTest={0.3} toneMapped={false} />
        </mesh>
      ))}
      {/* Mặt trước có hình nhân vật */}
      <mesh renderOrder={2}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshBasicMaterial map={sticker} transparent alphaTest={0.05} toneMapped={false} />
      </mesh>
    </Billboard>
  );
}

/** Hình bóng (silhouette) của sticker, tô màu nhân vật đậm hơn — dùng làm cạnh dày */
function makeSilhouetteTexture(src: HTMLCanvasElement, color: string) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  const base = new THREE.Color(color).multiplyScalar(0.72);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Đế quân cờ 3D bóng loáng màu người chơi + viền vàng */
function PawnBase({ color, active }: { color: string; active: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.42, 0.12, 28]} />
        <meshStandardMaterial color={color} roughness={0.25} metalness={0.35} emissive={color} emissiveIntensity={active ? 0.35 : 0.1} />
      </mesh>
      {/* Gờ vàng thấp dưới chân đế (không vòng lên trên để khỏi đè lên chân nhân vật) */}
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.45, 0.47, 0.04, 32]} />
        <meshStandardMaterial color="#fcd34d" metalness={0.8} roughness={0.2} />
      </mesh>
    </group>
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

  const preset = getCharacterForPlayer(player, playerOrderIndex);
  const bubbleText = isActiveTurn ? getBubbleText(phase, player.position, player.inJail) : null;

  useEffect(() => {
    const [wx, , wz] = getTileWorldPos(player.position);
    const [ox, oz] = getPawnSlotOffset(slotIndex, totalOnTile, player.position);
    if (groupRef.current) {
      groupRef.current.position.set(wx + ox, BASE_Y, wz + oz);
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
      diamondRef.current.position.y = 2.32 + Math.sin(clock.getElapsedTime() * 4.5) * 0.08;
    }

    const [ox, oz] = getPawnSlotOffset(slotIndex, totalOnTile, player.position);

    if (hopProgressRef.current >= 1 && queueRef.current.length > 0) {
      const nextTile = queueRef.current.shift()!;
      const [nx, , nz] = getTileWorldPos(nextTile);
      hopTargetTileRef.current = nextTile;
      hopStartRef.current.copy(groupRef.current.position);
      const [hx, hz] = getPawnSlotOffset(slotIndex, totalOnTile, nextTile);
      hopEndRef.current.set(nx + hx, BASE_Y, nz + hz);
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
      const y = BASE_Y + Math.sin(t * Math.PI) * jumpHeight;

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
      groupRef.current.position.y = BASE_Y + idleBob;
      groupRef.current.scale.set(1, 1, 1);
    }
  });

  if (player.isBankrupt) return null;

  return (
    <group ref={groupRef}>
      {/* Bóng chân mềm tối giúp nhân vật đứng cực chắc trên mặt ô */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.5, 24]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.42} />
      </mesh>

      {/* Đế quân cờ 3D */}
      <PawnBase color={preset.color} active={isActiveTurn} />

      {/* Nhân vật Chibi 3D Glossy dựng đứng quay mặt về camera */}
      <Suspense fallback={null}>
        <ChibiSprite imageUrl={preset.token} color={preset.color} />
      </Suspense>

      {/* Kim cương 3D xoay trên đỉnh đầu người đang tới lượt (y hệt Ảnh 2 ZingPlay!) */}
      {isActiveTurn && (
        <mesh ref={diamondRef} position={[0, 2.32, 0]} castShadow>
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
        <Html position={[0, 2.62, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="relative bg-white/95 text-slate-900 px-2 py-0.5 rounded-xl shadow-lg border border-sky-200 text-[11px] font-black whitespace-nowrap">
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
