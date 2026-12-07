import { memo, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getCharacterForSlot } from '../data/boardTiles';
import type { GameStateDto, OwnershipDto } from '../types/game';
import { Board32 } from './Board32';
import { TokenMesh } from './TokenMesh';
import { Dice3D } from './Dice3D';
import { WealthPile } from './WealthPile';
import { MoneyTransferEffect, type MoneyTransferAnim } from './MoneyTransferEffect';
import { pawnCameraTracker } from './cameraTracker';

interface BoardSceneProps {
  gameState: GameStateDto;
  myPlayerId: string | null;
  resetCameraCount: number;
  autoFollowCamera: boolean;
  rollSeq: number;
  moneyTransfers: MoneyTransferAnim[];
  onSelectTile: (tileId: number) => void;
}

const CAMERA_FOV = 28;
const BOARD_W = 13.3; // cạnh đế bàn cờ

/**
 * Camera Isometric 45° tự tính khoảng cách để TOÀN BỘ bàn cờ vừa khít khung hình
 * (giống ZingPlay): FOV hẹp -> ít méo phối cảnh, cạnh xa không bị bé tí.
 */
function getResponsiveOverviewPos(width: number, height: number): [number, number, number] {
  const aspect = width / Math.max(1, height);
  const elev = aspect < 0.85 ? 52 : 38; // màn ngang: góc thấp, bàn dẹt rộng như ZingPlay
  const el = (elev * Math.PI) / 180;
  const diag = BOARD_W * Math.SQRT2;
  const needH = diag * Math.sin(el) + 1.0; // sát mép màn hình, HUD đè lên 4 góc
  const needW = diag * (aspect < 0.85 ? 0.82 : 0.95); // cho phép tràn nhẹ 2 đầu hình thoi
  const t = 2 * Math.tan((CAMERA_FOV * Math.PI) / 360);
  const d = Math.max(needH / t, needW / (t * aspect));
  const h = d * Math.cos(el) / Math.SQRT2;
  return [h, d * Math.sin(el), h];
}

function SmartCameraRig({
  resetCount,
  autoFollow,
}: {
  resetCount: number;
  autoFollow: boolean;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, size } = useThree();

  const userDraggingRef = useRef(false);
  const modeRef = useRef<'idle' | 'following' | 'returning'>('idle');
  const desiredPosRef = useRef(new THREE.Vector3());
  const desiredTargetRef = useRef(new THREE.Vector3(0, 0, 0));

  const overviewPos = useMemo(
    () => getResponsiveOverviewPos(size.width, size.height),
    [size.width, size.height]
  );

  // Đặt góc nhìn chuẩn ngay khi mở game hoặc khi đổi kích thước màn hình / xoay ngang điện thoại
  useEffect(() => {
    camera.position.set(...overviewPos);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, -0.3, 0);
      controlsRef.current.update();
    }
    modeRef.current = 'idle';
  }, [overviewPos, camera]);

  // Nút Reset góc nhìn 🎯
  useEffect(() => {
    if (resetCount === 0) return;
    modeRef.current = 'returning';
  }, [resetCount]);

  useFrame((_, delta) => {
    if (!controlsRef.current || userDraggingRef.current) return;

    const now = performance.now();
    const recentlyLanded = pawnCameraTracker.lastMoveEndedAt > 0 && now - pawnCameraTracker.lastMoveEndedAt < 650;

    if (autoFollow && (pawnCameraTracker.isMoving || recentlyLanded)) {
      modeRef.current = 'following';
    } else if (modeRef.current === 'following') {
      // Hết giai đoạn bám nhân vật -> tự động mở rộng mượt trở lại góc toàn cảnh!
      modeRef.current = 'returning';
    }

    if (modeRef.current === 'following') {
      // Phóng cận & bám mượt nhân vật đang nhảy!
      desiredTargetRef.current.set(
        pawnCameraTracker.livePos.x,
        0.5,
        pawnCameraTracker.livePos.z
      );
      desiredPosRef.current.set(
        pawnCameraTracker.livePos.x + 8.2,
        9.0,
        pawnCameraTracker.livePos.z + 8.2
      );

      const speed = Math.min(1, delta * 4.5);
      camera.position.lerp(desiredPosRef.current, speed);
      controlsRef.current.target.lerp(desiredTargetRef.current, speed * 1.25);
      controlsRef.current.update();
    } else if (modeRef.current === 'returning') {
      desiredTargetRef.current.set(0, -0.3, 0);
      desiredPosRef.current.set(...overviewPos);

      const speed = Math.min(1, delta * 3.4);
      camera.position.lerp(desiredPosRef.current, speed);
      controlsRef.current.target.lerp(desiredTargetRef.current, speed);
      controlsRef.current.update();

      if (
        camera.position.distanceTo(desiredPosRef.current) < 0.08 &&
        controlsRef.current.target.distanceTo(desiredTargetRef.current) < 0.05
      ) {
        modeRef.current = 'idle';
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.08}
      minDistance={6}
      maxDistance={48}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI / 2.25}
      target={[0, -0.3, 0]}
      onStart={() => {
        // Người chơi tự xoay/zoom -> lập tức nhường quyền điều khiển, không giật lại!
        userDraggingRef.current = true;
        modeRef.current = 'idle';
      }}
      onEnd={() => {
        userDraggingRef.current = false;
      }}
    />
  );
}

export const BoardScene = memo(function BoardScene({
  gameState,
  myPlayerId,
  resetCameraCount,
  autoFollowCamera,
  rollSeq,
  moneyTransfers = [],
  onSelectTile,
}: BoardSceneProps) {
  const ownershipByTile: Record<number, OwnershipDto> = useMemo(
    () => Object.fromEntries(gameState.ownerships.map((o) => [o.tileId, o])),
    [gameState.ownerships]
  );
  const playerColors: Record<string, string> = useMemo(
    () => Object.fromEntries(gameState.players.map((p, idx) => [p.id, getCharacterForSlot(idx).color])),
    [gameState.players]
  );

  const me = gameState.players.find((p) => p.id === myPlayerId);
  const currentPlayer = gameState.players[gameState.currentPlayerIndex];
  const isMyTurn = gameState.currentPlayerId === myPlayerId;
  const canBusSelect = isMyTurn && gameState.phase === 'WaitBus';
  const showStepNumbers = gameState.phase === 'WaitRoll' && !currentPlayer?.inJail;

  const { activePlayers, playersByTile } = useMemo(() => {
    const active = gameState.players.filter((p) => !p.isBankrupt);
    const byTile: Record<number, string[]> = {};
    for (const p of active) {
      (byTile[p.position] ??= []).push(p.id);
    }
    return { activePlayers: active, playersByTile: byTile };
  }, [gameState.players]);

  return (
    <div
      className="w-full h-full touch-none relative"
      style={{
        background:
          'radial-gradient(ellipse at 50% 45%, #6d4fc2 0%, #43309a 50%, #1f1654 100%)',
      }}
    >
      {/* Nền sao đêm lấp lánh nhẹ (phong cách Đêm Lễ Hội Ảnh 2) */}
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(2px 2px at 14% 22%, #fef08a, transparent), radial-gradient(2px 2px at 82% 18%, #ffffff, transparent), radial-gradient(1.5px 1.5px at 26% 78%, #fde68a, transparent), radial-gradient(2px 2px at 72% 72%, #bae6fd, transparent), radial-gradient(1.5px 1.5px at 50% 10%, #ffffff, transparent), radial-gradient(2px 2px at 90% 52%, #fed7aa, transparent)',
        }}
      />

      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [18, 22, 18], fov: CAMERA_FOV, near: 0.5, far: 200 }}
      >
        {/* Ánh sáng ấm lễ hội làm nổi khối bàn cờ, cọc tiền & thỏi vàng ánh kim */}
        <ambientLight intensity={1.35} />
        <hemisphereLight args={['#fef3c7', '#312e81', 0.7]} />
        <directionalLight
          position={[11, 20, 9]}
          intensity={1.3}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
        />
        <pointLight position={[-10, 6, -10]} intensity={0.45} color="#fb923c" />

        {/* Bàn cờ 32 ô Việt Nam + mây + đèn trời + số bước 1..12 */}
        <Board32
          ownershipByTile={ownershipByTile}
          playerColors={playerColors}
          canBusSelect={canBusSelect}
          myPosition={me?.position}
          activePlayerPosition={currentPlayer?.position}
          showStepNumbers={showStepNumbers}
          turnDeadlineUtc={gameState.turnDeadlineUtc}
          onSelectTile={onSelectTile}
        />

        {/* 4 Chồng tiền vẽ vân tờ tiền thật + thỏi vàng/bạc hình thang theo đúng số dư */}
        {gameState.players.map((p, idx) => (
          <WealthPile
            key={p.id}
            player={{ ...p, color: getCharacterForSlot(idx).color }}
            slotIndex={idx}
          />
        ))}

        {/* Hiệu ứng đàn tiền bay vòng cung 3D khi qua Xuất phát / mua đất / trả phí */}
        <MoneyTransferEffect transfers={moneyTransfers} />

        {/* 2 viên xúc xắc 3D phẳng mịn + khung số tổng */}
        <Dice3D lastDice={gameState.lastDice} rollSeq={rollSeq} />

        {/* Quân cờ Chibi 3D Glossy nhảy từng ô + kim cương chỉ lượt */}
        {activePlayers.map((p) => {
          const orderIndex = gameState.players.findIndex((x) => x.id === p.id);
          const group = playersByTile[p.position] ?? [p.id];
          const slotIndex = group.indexOf(p.id);
          return (
            <TokenMesh
              key={p.id}
              player={p}
              playerOrderIndex={orderIndex}
              slotIndex={slotIndex}
              totalOnTile={group.length}
              isActiveTurn={p.id === gameState.currentPlayerId}
              phase={gameState.phase}
            />
          );
        })}

        {/* Camera sát tràn màn hình + Tự động bám nhân vật khi nhảy rồi mở rộng lại */}
        <SmartCameraRig resetCount={resetCameraCount} autoFollow={autoFollowCamera} />
      </Canvas>
    </div>
  );
});
