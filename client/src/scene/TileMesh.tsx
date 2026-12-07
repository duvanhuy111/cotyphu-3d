import { Suspense, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import type { BoardTileMeta } from '../data/boardTiles';
import type { OwnershipDto } from '../types/game';
import { formatMoney } from '../types/game';
import { getTileInwardDir, getTileRotationY, getTileWorldPos, TILE_SIZE } from './boardCoords';
import { BuildingMesh } from './BuildingMesh';
import { getTileBounceState } from './tileImpact';

interface TileMeshProps {
  tile: BoardTileMeta;
  ownership?: OwnershipDto;
  ownerColor?: string;
  canBusClick: boolean;
  stepAhead?: number; // 1..12 nếu nằm phía trước quân cờ đang tới lượt
  onSelectTile: (tileId: number) => void;
}

/** Công trình địa danh dựng đứng trên ô, luôn quay mặt về camera (như ZingPlay) */
function LandmarkSprite({ url, size }: { url: string; size: number }) {
  const map = useTexture(url);
  useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }, [map]);
  return (
    <Billboard lockX lockZ position={[0, size * 0.5, 0]}>
      <mesh renderOrder={5}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={map} transparent alphaTest={0.08} depthWrite={false} toneMapped={false} />
      </mesh>
    </Billboard>
  );
}

function RainbowWheelDisc() {
  const colors = ['#ef4444', '#f59e0b', '#eab308', '#22c55e', '#0ea5e9', '#8b5cf6'];
  const seg = (Math.PI * 2) / colors.length;
  return (
    <group position={[0, 0.16, 0.005]}>
      {colors.map((c, i) => (
        <mesh key={i} rotation={[0, 0, i * seg]}>
          <circleGeometry args={[0.3, 12, 0, seg]} />
          <meshBasicMaterial color={c} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.002]}>
        <circleGeometry args={[0.09, 14]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

export function TileMesh({ tile, ownership, ownerColor, canBusClick, stepAhead, onSelectTile }: TileMeshProps) {
  const [hovered, setHovered] = useState(false);
  const tileGroupRef = useRef<THREE.Group>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  const [x, , z] = getTileWorldPos(tile.id);
  const rotY = getTileRotationY(tile.id);
  const [inX, inZ] = getTileInwardDir(tile.id);
  const isCorner = tile.type === 'Start' || tile.type === 'Jail' || tile.type === 'Bus' || tile.type === 'Visit';
  const isWheelTile = tile.type === 'Chance' || tile.type === 'Chest';
  const isBuyable = tile.type === 'City' || tile.type === 'Resort';

  useFrame(({ clock }) => {
    const { yOffset, glow } = getTileBounceState(tile.id);

    if (tileGroupRef.current) {
      tileGroupRef.current.position.y = yOffset;
    }

    if (pulseRef.current) {
      const mat = pulseRef.current.material as THREE.MeshStandardMaterial;
      if (canBusClick) {
        const s = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 5.5);
        mat.emissive.set('#facc15');
        mat.emissiveIntensity = 0.35 + s * 0.55;
      } else if (glow > 0.01) {
        mat.emissive.set('#fde047');
        mat.emissiveIntensity = glow * 0.55;
      } else if (hovered) {
        mat.emissive.set('#ffffff');
        mat.emissiveIntensity = 0.22;
      } else {
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    }
  });

  // Phong cách ZingPlay (Ảnh 2): Ô địa danh tô ĐẬM màu nhóm để chữ TRẮNG IN HOA đọc cực rõ trên điện thoại!
  const tileSurfaceColor = useMemo(() => {
    if (ownership?.mortgaged) return '#64748b';
    if (isCorner || isBuyable) return tile.color;
    if (tile.type === 'Tax') return '#ef4444';
    return '#f8fafc';
  }, [ownership?.mortgaged, isCorner, isBuyable, tile.color, tile.type]);

  const priceLabel = useMemo(() => {
    if (tile.type === 'Tax') return '1 TỶ';
    if (!tile.buyPrice) return '';
    if (ownership && tile.fees) {
      const idx = Math.max(0, Math.min(tile.fees.length - 1, ownership.floors - 1));
      return formatMoney(tile.fees[idx]).toUpperCase();
    }
    return formatMoney(tile.buyPrice).toUpperCase();
  }, [tile, ownership]);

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
      {/* Khối ô 3D dày dặn, màu nổi bật kiểu ZingPlay */}
      <mesh ref={pulseRef} position={[0, 0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[TILE_SIZE - 0.06, 0.2, TILE_SIZE - 0.06]} />
        <meshStandardMaterial color={tileSurfaceColor} roughness={0.38} metalness={0.05} />
      </mesh>

      {/* Viền phát sáng màu CHỦ SỞ HỮU bao quanh mép ô khi đã được mua */}
      {ownerColor && (
        <mesh position={[0, 0.205, 0]}>
          <boxGeometry args={[TILE_SIZE - 0.02, 0.02, TILE_SIZE - 0.02]} />
          <meshStandardMaterial color={ownerColor} emissive={ownerColor} emissiveIntensity={0.45} transparent opacity={0.35} />
        </mesh>
      )}

      {/* Chữ TRẮNG TO ĐẬM trên mặt ô (dễ đọc trên điện thoại 6 inch!) */}
      <group position={[0, 0.212, 0]} rotation={[-Math.PI / 2, 0, rotY]}>
        {isWheelTile && <RainbowWheelDisc />}

        <Text
          position={[0, isWheelTile ? -0.34 : isCorner ? 0.15 : -0.08, 0.01]}
          fontSize={isCorner ? 0.24 : isBuyable ? 0.235 : 0.2}
          fontWeight={900}
          maxWidth={1.3}
          lineHeight={1.05}
          textAlign="center"
          color={isWheelTile ? '#0f172a' : '#ffffff'}
          anchorX="center"
          anchorY="middle"
          outlineWidth={isWheelTile ? 0.012 : 0.022}
          outlineColor={isWheelTile ? '#ffffff' : '#0f172a'}
        >
          {tile.name.toUpperCase()}
        </Text>

        {!isCorner && priceLabel && (
          <Text
            position={[0, -0.47, 0.012]}
            fontSize={0.23}
            fontWeight={900}
            color={ownership ? '#fef08a' : '#fef9c3'}
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.02}
            outlineColor="#0f172a"
          >
            {priceLabel}
          </Text>
        )}

        {tile.id === 1 && (
          <Text position={[0, -0.24, 0.01]} fontSize={0.16} fontWeight={900} color="#fef08a" outlineWidth={0.02} outlineColor="#0f172a" anchorX="center" anchorY="middle">
            +2 TỶ
          </Text>
        )}
        {tile.id === 9 && (
          <Text position={[0, -0.24, 0.01]} fontSize={0.13} fontWeight={800} color="#fde68a" outlineWidth={0.016} outlineColor="#0f172a" anchorX="center" anchorY="middle">
            GIỮ 2 LƯỢT
          </Text>
        )}
        {tile.id === 17 && (
          <Text position={[0, -0.24, 0.01]} fontSize={0.13} fontWeight={800} color="#e0f2fe" outlineWidth={0.016} outlineColor="#0f172a" anchorX="center" anchorY="middle">
            BAY BẤT KỲ
          </Text>
        )}
      </group>

      {/* SỐ BƯỚC 1..12 MÀU VÀNG ÓNG đánh dọc mép ngoài các ô phía trước nhân vật (y hệt Ảnh 2 ZingPlay!) */}
      {stepAhead !== undefined && stepAhead >= 1 && stepAhead <= 12 && !isCorner && (
        <group position={[-inX * 0.88, 0.24, -inZ * 0.88]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
          <Text
            fontSize={0.4}
            fontWeight={900}
            color="#fde047"
            outlineWidth={0.03}
            outlineColor="#78350f"
            anchorX="center"
            anchorY="middle"
          >
            {String(stepAhead)}
          </Text>
        </group>
      )}

      {/* Địa danh 3D dựng đứng khi ô còn trống (mua rồi thì thay bằng nhà của chủ) */}
      {tile.landmarkImage && !ownership && (
        <group position={[inX * 0.38, 0.2, inZ * 0.38]}>
          <Suspense fallback={null}>
            <LandmarkSprite url={tile.landmarkImage} size={isCorner ? 1.5 : 1.25} />
          </Suspense>
        </group>
      )}

      {/* Tòa nhà 4 cấp kiến trúc hoặc Đảo Resort 3D */}
      {ownership && ownerColor && (tile.type === 'City' || tile.type === 'Resort') && (
        <BuildingMesh
          type={tile.type}
          floors={ownership.floors}
          ownerColor={ownerColor}
          mortgaged={ownership.mortgaged}
          position={[inX * 0.44, 0.2, inZ * 0.44]}
          rotationY={rotY}
        />
      )}
    </group>
  );
}
