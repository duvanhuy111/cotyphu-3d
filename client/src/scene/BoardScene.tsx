import { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getCharacterForSlot } from '../data/boardTiles';
import type { GameStateDto, OwnershipDto } from '../types/game';
import { Board32 } from './Board32';
import { TokenMesh } from './TokenMesh';
import { Dice3D } from './Dice3D';
import { WealthPile } from './WealthPile';

interface BoardSceneProps {
  gameState: GameStateDto;
  myPlayerId: string | null;
  resetCameraCount: number;
  rollSeq: number;
  onSelectTile: (tileId: number) => void;
}

// Góc Isometric 45° hình thoi chuẩn Business Tour (Ô 01 XUẤT PHÁT ở đáy, Ô 17 BẾN XE ở đỉnh)
const DEFAULT_CAM_POS: [number, number, number] = [14.6, 15.6, 14.6];

function CameraRig({ resetCount }: { resetCount: number }) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();

  useEffect(() => {
    if (resetCount === 0) return;
    camera.position.set(...DEFAULT_CAM_POS);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [resetCount, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.08}
      minDistance={9}
      maxDistance={32}
      minPolarAngle={0.25}
      maxPolarAngle={Math.PI / 2.25}
      target={[0, 0, 0]}
    />
  );
}

export function BoardScene({ gameState, myPlayerId, resetCameraCount, rollSeq, onSelectTile }: BoardSceneProps) {
  const ownershipByTile: Record<number, OwnershipDto> = Object.fromEntries(
    gameState.ownerships.map((o) => [o.tileId, o])
  );
  // Đồng bộ màu nhân vật chuẩn Business Tour theo slot 0..3
  const playerColors: Record<string, string> = Object.fromEntries(
    gameState.players.map((p, idx) => [p.id, getCharacterForSlot(idx).color])
  );

  const me = gameState.players.find((p) => p.id === myPlayerId);
  const isMyTurn = gameState.currentPlayerId === myPlayerId;
  const canBusSelect = isMyTurn && gameState.phase === 'WaitBus';

  const activePlayers = gameState.players.filter((p) => !p.isBankrupt);
  const playersByTile: Record<number, string[]> = {};
  for (const p of activePlayers) {
    (playersByTile[p.position] ??= []).push(p.id);
  }

  return (
    <div
      className="w-full h-full touch-none"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #e0f4ff 0%, #a9dcf7 55%, #8ecdf0 100%)',
      }}
    >
      {/* Họa tiết ô vuông chìm nhẹ trên nền trời giống Business Tour */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(45deg, #ffffff 25%, transparent 25%, transparent 75%, #ffffff 75%, #ffffff), linear-gradient(45deg, #ffffff 25%, transparent 25%, transparent 75%, #ffffff 75%, #ffffff)',
          backgroundSize: '88px 88px',
          backgroundPosition: '0 0, 44px 44px',
        }}
      />

      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: DEFAULT_CAM_POS, fov: 36, near: 0.1, far: 120 }}
      >
        {/* Ánh sáng ban ngày tươi sáng, sạch sẽ kiểu Business Tour */}
        <ambientLight intensity={0.95} />
        <hemisphereLight args={['#ffffff', '#bae6fd', 0.65]} />
        <directionalLight
          position={[12, 22, 10]}
          intensity={1.15}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
        />

        {/* Bàn cờ 32 ô Việt Nam + bản đồ + 4 công trình góc + đồng hồ 3D */}
        <Board32
          ownershipByTile={ownershipByTile}
          playerColors={playerColors}
          canBusSelect={canBusSelect}
          myPosition={me?.position}
          turnDeadlineUtc={gameState.turnDeadlineUtc}
          onSelectTile={onSelectTile}
        />

        {/* 4 Chồng tiền xanh / thỏi bạc / thỏi vàng thực tế theo đúng số dư của 4 người chơi */}
        {gameState.players.map((p, idx) => (
          <WealthPile
            key={p.id}
            player={{ ...p, color: getCharacterForSlot(idx).color }}
            slotIndex={idx}
          />
        ))}

        {/* 2 viên xúc xắc 3D phẳng mịn + khung số tổng khi tung xong */}
        <Dice3D lastDice={gameState.lastDice} rollSeq={rollSeq} />

        {/* Quân cờ Chibi hoạt hình 2.5D nhảy từng ô */}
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

        {/* Mặc định Isometric 45° + xoay/zoom tự do + reset góc nhìn */}
        <CameraRig resetCount={resetCameraCount} />
      </Canvas>
    </div>
  );
}
