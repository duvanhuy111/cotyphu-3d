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

const BOARD_W = 13.3; // cạnh đế bàn cờ
const CAM_DIST = 40;

/** Góc nhìn isometric hình thoi (xoay 45°) giống ZingPlay */
function getViewDir(aspect: number): THREE.Vector3 {
  const el = ((aspect < 0.85 ? 46 : 30) * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(el) / Math.SQRT2, Math.sin(el), Math.cos(el) / Math.SQRT2);
}

/** Mức zoom (pixel / 1 đơn vị) để cả bàn cờ hình thoi vừa khít màn hình */
function getFitZoom(width: number, height: number): number {
  const aspect = width / Math.max(1, height);
  const dir = getViewDir(aspect);
  const sinEl = dir.y;
  const cosEl = Math.sqrt(1 - sinEl * sinEl);
  const diag = BOARD_W * Math.SQRT2;
  const needW = diag * (aspect < 0.85 ? 0.97 : 1.0);
  const needH = diag * sinEl + 1.3 * cosEl + 0.7; // + quân cờ / nhà / thanh nút dưới
  return Math.min(width / needW, height / needH);
}

/**
 * Camera Isometric hình thoi:
 *  - 1 ngón kéo = di chuyển bàn cờ, 2 ngón chụm/mở = thu nhỏ/phóng to (chuột: kéo + lăn chuột)
 *  - Tự bám quân cờ khi nhảy, nhưng khi người chơi đã tự chỉnh thì GIỮ NGUYÊN cho tới khi bấm 🎯
 */
function SmartCameraRig({ resetCount, autoFollow }: { resetCount: number; autoFollow: boolean }) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, size } = useThree();
  const ortho = camera as THREE.OrthographicCamera;

  const userControlledRef = useRef(false);
  const modeRef = useRef<"idle" | "following" | "returning">("idle");
  const desiredTarget = useRef(new THREE.Vector3());

  const aspect = size.width / Math.max(1, size.height);
  const viewDir = useMemo(() => getViewDir(aspect), [aspect]);
  const fitZoom = useMemo(() => getFitZoom(size.width, size.height), [size.width, size.height]);

  const place = (target: THREE.Vector3) => {
    camera.position.copy(target).addScaledVector(viewDir, CAM_DIST);
    controlsRef.current?.target.copy(target);
  };

  // Khởi tạo / xoay màn hình: về toàn cảnh
  useEffect(() => {
    place(new THREE.Vector3(0, 0, 0));
    ortho.zoom = fitZoom;
    ortho.updateProjectionMatrix();
    controlsRef.current?.update();
    userControlledRef.current = false;
    modeRef.current = "idle";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitZoom, viewDir]);

  // Nút 🎯 Đặt lại góc nhìn
  useEffect(() => {
    if (resetCount === 0) return;
    userControlledRef.current = false;
    modeRef.current = "returning";
  }, [resetCount]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    // Không cho kéo bàn cờ trôi mất khỏi màn hình
    const t = controls.target;
    const lim = BOARD_W * 0.6;
    if (Math.abs(t.x) > lim || Math.abs(t.z) > lim || Math.abs(t.y) > lim) {
      place(
        new THREE.Vector3(
          THREE.MathUtils.clamp(t.x, -lim, lim),
          THREE.MathUtils.clamp(t.y, -lim, lim),
          THREE.MathUtils.clamp(t.z, -lim, lim)
        )
      );
      controls.update();
    }

    if (userControlledRef.current) return;

    const now = performance.now();
    const recentlyLanded = pawnCameraTracker.lastMoveEndedAt > 0 && now - pawnCameraTracker.lastMoveEndedAt < 650;
    if (autoFollow && (pawnCameraTracker.isMoving || recentlyLanded)) modeRef.current = "following";
    else if (modeRef.current === "following") modeRef.current = "returning";

    if (modeRef.current === "idle") return;

    let goalZoom = fitZoom;
    if (modeRef.current === "following") {
      desiredTarget.current.set(pawnCameraTracker.livePos.x, 0, pawnCameraTracker.livePos.z);
      goalZoom = fitZoom * 1.7;
    } else {
      desiredTarget.current.set(0, 0, 0);
    }

    const k = Math.min(1, delta * (modeRef.current === "following" ? 4.5 : 3.4));
    place(t.clone().lerp(desiredTarget.current, k));
    ortho.zoom += (goalZoom - ortho.zoom) * k;
    ortho.updateProjectionMatrix();
    controls.update();

    if (
      modeRef.current === "returning" &&
      t.distanceTo(desiredTarget.current) < 0.03 &&
      Math.abs(ortho.zoom - goalZoom) < 0.2
    ) {
      modeRef.current = "idle";
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableRotate={false}
      enablePan
      enableZoom
      screenSpacePanning
      enableDamping
      dampingFactor={0.12}
      zoomSpeed={1.4}
      minZoom={fitZoom * 0.75}
      maxZoom={fitZoom * 4}
      touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }}
      mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
      onStart={() => {
        // Người chơi tự kéo / chụm 2 ngón -> nhường quyền camera hoàn toàn
        userControlledRef.current = true;
        modeRef.current = "idle";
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
        orthographic
        camera={{ position: [24, 23, 24], zoom: 40, near: 0.1, far: 200 }}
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
