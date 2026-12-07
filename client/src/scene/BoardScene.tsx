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

/**
 * Tính vị trí camera Isometric 45° sát tràn màn hình theo tỷ lệ điện thoại ngang / dọc / laptop.
 */
function getResponsiveOverviewPos(width: number, height: number): [number, number, number] {
  const aspect = width / Math.max(1, height);
  if (aspect < 0.85) {
    // Điện thoại màn hình dọc -> lùi nhẹ để không cắt mất 2 góc trái/phải
    return [14.2, 15.0, 14.2];
  }
  if (aspect >= 1.75) {
    // Điện thoại màn hình ngang (20:9, 19.5:9) -> kéo GẦN & GÓC THẤP giống Ảnh 2 ZingPlay!
    return [10.4, 9.6, 10.4];
  }
  // Laptop / Tablet (16:9, 16:10)
  return [11.6, 11.0, 11.6];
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
        pawnCameraTracker.livePos.x + 5.6,
        6.4,
        pawnCameraTracker.livePos.z + 5.6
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
      minDistance={6.5}
      maxDistance={28}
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
          'radial-gradient(ellipse at 50% 42%, #432b85 0%, #241957 52%, #110b2e 100%)',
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
        camera={{ position: [11.6, 11.0, 11.6], fov: 38, near: 0.1, far: 120 }}
      >
        {/* Ánh sáng ấm lễ hội làm nổi khối bàn cờ, cọc tiền & thỏi vàng ánh kim */}
        <ambientLight intensity={0.95} />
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
