import { Suspense, useMemo } from 'react';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { BOARD_TILES } from '../data/boardTiles';
import type { OwnershipDto } from '../types/game';
import { BOARD_SPAN, CENTER_SPAN } from './boardCoords';
import { TileMesh } from './TileMesh';
import { CornerLandmarks } from './CornerLandmarks';

interface Board32Props {
  ownershipByTile: Record<number, OwnershipDto>;
  playerColors: Record<string, string>;
  canBusSelect: boolean;
  myPosition?: number;
  turnDeadlineUtc: string | null;
  onSelectTile: (tileId: number) => void;
}

function CenterVietnamEmblem() {
  // Dùng ảnh đã cắt sạch tuyệt đối (không lòi 1 pixel chữ viền cũ)
  const texture = useTexture('/textures/center_map.png');

  const configured = useMemo(() => {
    const t = texture.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [texture]);

  return (
    <mesh position={[0, 0.148, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[CENTER_SPAN - 0.36, CENTER_SPAN - 0.36]} />
      <meshStandardMaterial map={configured} roughness={0.6} />
    </mesh>
  );
}

export function Board32({
  ownershipByTile,
  playerColors,
  canBusSelect,
  myPosition,
  turnDeadlineUtc,
  onSelectTile,
}: Board32Props) {
  return (
    <group>
      {/* Đế bàn cờ trắng/xám sáng nổi khối (Business Tour style) */}
      <mesh position={[0, -0.22, 0]} receiveShadow castShadow>
        <boxGeometry args={[BOARD_SPAN + 0.55, 0.44, BOARD_SPAN + 0.55]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.45} />
      </mesh>
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SPAN + 0.35, 0.08, BOARD_SPAN + 0.35]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.4} />
      </mesh>

      {/* Viền cỏ xanh non tươi sáng bao quanh lòng bàn cờ */}
      <mesh position={[0, 0.07, 0]} receiveShadow>
        <boxGeometry args={[CENTER_SPAN + 0.04, 0.13, CENTER_SPAN + 0.04]} />
        <meshStandardMaterial color="#a3d95c" roughness={0.72} />
      </mesh>

      {/* Bản đồ Việt Nam sạch đẹp ở giữa bàn (để lộ trọn vẹn ô KHÍ VẬN & CƠ HỘI, đã bỏ 2 hộp che) */}
      <Suspense fallback={null}>
        <CenterVietnamEmblem />
      </Suspense>

      {/* 4 Công trình góc 3D + Bảng đồng hồ đếm ngược 3D */}
      <CornerLandmarks turnDeadlineUtc={turnDeadlineUtc} />

      {/* 32 Ô bàn cờ thật */}
      {BOARD_TILES.map((tile) => {
        const own = ownershipByTile[tile.id];
        const ownerColor = own ? playerColors[own.ownerId] : undefined;
        const canBusClick = canBusSelect && tile.id !== myPosition;

        return (
          <TileMesh
            key={tile.id}
            tile={tile}
            ownership={own}
            ownerColor={ownerColor}
            canBusClick={canBusClick}
            onSelectTile={onSelectTile}
          />
        );
      })}
    </group>
  );
}
