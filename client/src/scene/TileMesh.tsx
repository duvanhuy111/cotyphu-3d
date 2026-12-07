import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { BoardTileMeta } from '../data/boardTiles';
import type { OwnershipDto } from '../types/game';
import { formatMoney } from '../types/game';
import { getTileFootprint, getTileInwardDir, getTileWorldPos, TILE_D, TILE_H } from './boardCoords';
import { BuildingMesh } from './BuildingMesh';
import { getTileBounceState } from './tileImpact';

interface TileMeshProps {
  tile: BoardTileMeta;
  ownership?: OwnershipDto;
  ownerColor?: string;
  canBusClick: boolean;
  /** Số bước (1..12) nếu ô nằm trên đường đi của lần tung xúc xắc vừa rồi */
  stepAhead?: number;
  /** Ô đích của lần tung vừa rồi */
  isMoveTarget?: boolean;
  onSelectTile: (tileId: number) => void;
}

const GAP = 0.07;
const TOP_T = 0.09; // độ dày lớp mặt ô sáng màu

function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
}

/**
 * Chọn góc xoay chữ để chữ chạy theo hướng `dir` (trên mặt đất) và luôn đọc xuôi
 * khi nhìn bàn cờ hình thoi từ phía trước (camera ở hướng +x,+z).
 */
function readableAngle(dirX: number, dirZ: number): number {
  let theta = Math.atan2(-dirZ, dirX);
  // vector "đỉnh chữ" = (-sinθ, -cosθ); phải hướng ra xa camera (-x,-z)
  if (Math.sin(theta) + Math.cos(theta) < 0) theta += Math.PI;
  return theta;
}

export function TileMesh({
  tile,
  ownership,
  ownerColor,
  canBusClick,
  stepAhead,
  isMoveTarget,
  onSelectTile,
}: TileMeshProps) {
  const [hovered, setHovered] = useState(false);
  const tileGroupRef = useRef<THREE.Group>(null);
  const topRef = useRef<THREE.Mesh>(null);

  const [x, , z] = getTileWorldPos(tile.id);
  const [sx, sz] = getTileFootprint(tile.id);
  const [inX, inZ] = getTileInwardDir(tile.id);
  const isCorner = tile.type === 'Start' || tile.type === 'Jail' || tile.type === 'Bus' || tile.type === 'Visit';
  const isWheelTile = tile.type === 'Chance' || tile.type === 'Chest';
  const isBuyable = tile.type === 'City' || tile.type === 'Resort';

  // Ô thường: chữ chạy dọc theo chiều sâu ô. Ô góc: chữ quay thẳng về camera.
  const textTheta = isCorner ? Math.PI / 4 : readableAngle(inX, inZ);
  // Hướng ra ngoài bàn cờ (để đặt số bước)
  const outward = useMemo<[number, number]>(() => {
    if (!isCorner) return [-inX, -inZ];
    return [Math.sign(x) / Math.SQRT2, Math.sign(z) / Math.SQRT2];
  }, [isCorner, inX, inZ, x, z]);

  useFrame(({ clock }) => {
    const { yOffset, glow } = getTileBounceState(tile.id);
    if (tileGroupRef.current) tileGroupRef.current.position.y = yOffset;

    if (topRef.current) {
      const mat = topRef.current.material as THREE.MeshStandardMaterial;
      const t = clock.getElapsedTime();
      if (canBusClick) {
        mat.emissive.set('#facc15');
        mat.emissiveIntensity = 0.35 + (0.5 + 0.5 * Math.sin(t * 5.5)) * 0.55;
      } else if (isMoveTarget) {
        mat.emissive.set('#fde047');
        mat.emissiveIntensity = 0.25 + (0.5 + 0.5 * Math.sin(t * 6)) * 0.45;
      } else if (glow > 0.01) {
        mat.emissive.set('#fde047');
        mat.emissiveIntensity = glow * 0.55;
      } else if (hovered) {
        mat.emissive.set('#ffffff');
        mat.emissiveIntensity = 0.18;
      } else {
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    }
  });

  // Ô địa danh tô ĐẬM màu nhóm, chữ TRẮNG IN HOA
  const topColor = useMemo(() => {
    if (ownership?.mortgaged) return '#64748b';
    if (isCorner || isBuyable) return tile.color;
    if (tile.type === 'Tax') return '#ef4444';
    return '#f1f5f9';
  }, [ownership?.mortgaged, isCorner, isBuyable, tile.color, tile.type]);
  const sideColor = useMemo(() => shade(topColor, 0.62), [topColor]);
  const darkText = isWheelTile;

  const priceLabel = useMemo(() => {
    if (tile.type === 'Tax') return '1 TỶ';
    if (!tile.buyPrice) return '';
    if (ownership && tile.fees) {
      const idx = Math.max(0, Math.min(tile.fees.length - 1, ownership.floors - 1));
      return formatMoney(tile.fees[idx]).toUpperCase();
    }
    return formatMoney(tile.buyPrice).toUpperCase();
  }, [tile, ownership]);

  const cornerSub =
    tile.id === 1 ? '+2 TỶ' : tile.id === 9 ? 'GIỮ 2 LƯỢT' : tile.id === 17 ? 'BAY BẤT KỲ' : tile.id === 25 ? 'AN TOÀN' : '';

  const w = sx - GAP;
  const d = sz - GAP;
  const textMax = isCorner ? TILE_D - 0.25 : TILE_D - 0.3;

  return (
    <group
      ref={tileGroupRef}
      position={[x, 0, z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelectTile(tile.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'default';
      }}
    >
      {/* Thân khối ô dày (mặt bên tối hơn cho cảm giác nổi khối) */}
      <RoundedBox args={[w, TILE_H - TOP_T * 0.5, d]} radius={0.06} smoothness={3} position={[0, (TILE_H - TOP_T * 0.5) / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={sideColor} roughness={0.55} />
      </RoundedBox>

      {/* Mặt ô sáng màu */}
      <RoundedBox
        ref={topRef}
        args={[w - 0.04, TOP_T, d - 0.04]}
        radius={0.04}
        smoothness={3}
        position={[0, TILE_H - TOP_T / 2, 0]}
        receiveShadow
      >
        <meshStandardMaterial color={topColor} roughness={0.42} />
      </RoundedBox>

      {/* Dải màu chủ sở hữu ở mép trong của ô */}
      {ownerColor && !isCorner && (
        <mesh position={[inX * (TILE_D / 2 - 0.2), TILE_H + 0.006, inZ * (TILE_D / 2 - 0.2)]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[inX !== 0 ? 0.3 : w - 0.12, inZ !== 0 ? 0.3 : d - 0.12]} />
          <meshBasicMaterial color={ownerColor} toneMapped={false} />
        </mesh>
      )}

      {/* Chữ trên mặt ô */}
      <group position={[0, TILE_H + 0.012, 0]} rotation={[-Math.PI / 2, 0, textTheta]}>
        <Text
          position={[0, isCorner ? (cornerSub ? 0.16 : 0) : priceLabel ? 0.2 : 0, 0]}
          fontSize={isCorner ? 0.36 : 0.31}
          fontWeight={900}
          maxWidth={textMax}
          lineHeight={1}
          textAlign="center"
          color={darkText ? '#0f172a' : '#ffffff'}
          anchorX="center"
          anchorY="middle"
          outlineWidth={darkText ? 0 : 0.028}
          outlineColor="#0f172a"
        >
          {tile.name.toUpperCase()}
        </Text>

        {!isCorner && priceLabel && (
          <Text
            position={[0, -0.32, 0.002]}
            fontSize={0.27}
            fontWeight={900}
            color={ownership ? '#fef08a' : '#fef9c3'}
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.026}
            outlineColor="#0f172a"
          >
            {priceLabel}
          </Text>
        )}

        {isCorner && cornerSub && (
          <Text
            position={[0, -0.26, 0.002]}
            fontSize={0.2}
            fontWeight={900}
            color="#fef08a"
            outlineWidth={0.022}
            outlineColor="#0f172a"
            anchorX="center"
            anchorY="middle"
          >
            {cornerSub}
          </Text>
        )}
      </group>

      {/* Số bước 1..N của lần tung xúc xắc vừa rồi, đặt ngay mép ngoài ô */}
      {stepAhead !== undefined && (
        <group
          position={[outward[0] * (TILE_D / 2 + 0.38), TILE_H * 0.5, outward[1] * (TILE_D / 2 + 0.38)]}
          rotation={[-Math.PI / 2, 0, Math.PI / 4]}
        >
          <Text
            fontSize={0.55}
            fontWeight={900}
            color={isMoveTarget ? '#ffffff' : '#fde047'}
            outlineWidth={0.05}
            outlineColor={isMoveTarget ? '#dc2626' : '#78350f'}
            anchorX="center"
            anchorY="middle"
          >
            {String(stepAhead)}
          </Text>
        </group>
      )}

      {/* Nhà / Resort của chủ sở hữu ở mép trong ô */}
      {ownership && ownerColor && (tile.type === 'City' || tile.type === 'Resort') && (
        <BuildingMesh
          type={tile.type}
          floors={ownership.floors}
          ownerColor={ownerColor}
          mortgaged={ownership.mortgaged}
          position={[inX * 0.55, TILE_H, inZ * 0.55]}
          rotationY={Math.atan2(-inX, -inZ)}
        />
      )}
    </group>
  );
}
