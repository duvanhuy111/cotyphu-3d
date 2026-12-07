import { Suspense, useMemo } from 'react';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { BOARD_TILES } from '../data/boardTiles';
import type { OwnershipDto } from '../types/game';
import { BOARD_SPAN, CENTER_SPAN } from './boardCoords';
import { TileMesh } from './TileMesh';
import { CornerLandmarks } from './CornerLandmarks';
import { FestivalBackdrop } from './FestivalBackdrop';

interface Board32Props {
  ownershipByTile: Record<number, OwnershipDto>;
  playerColors: Record<string, string>;
  canBusSelect: boolean;
  myPosition?: number;
  activePlayerPosition?: number;
  showStepNumbers: boolean;
  turnDeadlineUtc: string | null;
  onSelectTile: (tileId: number) => void;
}

function CenterVietnamEmblem() {
  const texture = useTexture('/textures/center_map.png');

  const configured = useMemo(() => {
    const t = texture.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [texture]);

  return (
    <mesh position={[0, 0.165, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[CENTER_SPAN - 0.34, CENTER_SPAN - 0.34]} />
      <meshStandardMaterial map={configured} roughness={0.55} />
    </mesh>
  );
}

export function Board32({
  ownershipByTile,
  playerColors,
  canBusSelect,
  myPosition,
  activePlayerPosition,
  showStepNumbers,
  turnDeadlineUtc,
  onSelectTile,
}: Board32Props) {
  return (
    <group>
      {/* Mây bồng bềnh & Đèn trời Hội An bao quanh bàn cờ */}
      <FestivalBackdrop />

      {/* Đế bàn cờ 3D dày dặn bo viền vàng đồng sang trọng trên nền đêm lễ hội */}
      <mesh position={[0, -0.32, 0]} receiveShadow castShadow>
        <boxGeometry args={[BOARD_SPAN + 0.62, 0.62, BOARD_SPAN + 0.62]} />
        <meshStandardMaterial color="#312e81" roughness={0.4} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.0, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SPAN + 0.4, 0.08, BOARD_SPAN + 0.4]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.3} metalness={0.55} />
      </mesh>

      {/* Viền vàng đồng bao lòng bàn cờ */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[CENTER_SPAN + 0.04, 0.14, CENTER_SPAN + 0.04]} />
        <meshStandardMaterial color="#d97706" roughness={0.45} metalness={0.3} />
      </mesh>

      {/* Bản đồ Việt Nam sạch đẹp ở giữa bàn */}
      <Suspense fallback={null}>
        <CenterVietnamEmblem />
      </Suspense>

      {/* 4 Công trình góc 3D + Bảng đồng hồ đếm ngược 3D */}
      <CornerLandmarks turnDeadlineUtc={turnDeadlineUtc} />

      {/* 32 Ô bàn cờ thật (tô màu đậm chữ trắng + số bước 1..12) */}
      {BOARD_TILES.map((tile) => {
        const own = ownershipByTile[tile.id];
        const ownerColor = own ? playerColors[own.ownerId] : undefined;
        const canBusClick = canBusSelect && tile.id !== myPosition;

        let stepAhead: number | undefined;
        if (showStepNumbers && activePlayerPosition !== undefined) {
          const dist = (tile.id - activePlayerPosition + 32) % 32;
          if (dist >= 1 && dist <= 12) stepAhead = dist;
        }

        return (
          <TileMesh
            key={tile.id}
            tile={tile}
            ownership={own}
            ownerColor={ownerColor}
            canBusClick={canBusClick}
            stepAhead={stepAhead}
            onSelectTile={onSelectTile}
          />
        );
      })}
    </group>
  );
}
