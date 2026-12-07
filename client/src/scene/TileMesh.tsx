import { Suspense, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text, useTexture } from '@react-three/drei';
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
  onSelectTile: (tileId: number) => void;
}

function LandmarkDecal({ src, hasBuilding }: { src: string; hasBuilding: boolean }) {
  const tex = useTexture(src);
  const configured = useMemo(() => {
    const t = tex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [tex]);

  return (
    <mesh position={[0, hasBuilding ? -0.02 : 0.06, 0.004]}>
      <planeGeometry args={[hasBuilding ? 0.52 : 0.74, hasBuilding ? 0.52 : 0.74]} />
      <meshBasicMaterial map={configured} transparent alphaTest={0.05} />
    </mesh>
  );
}

function RainbowWheelDisc() {
  const colors = ['#ef4444', '#f59e0b', '#eab308', '#22c55e', '#0ea5e9', '#8b5cf6'];
  const seg = (Math.PI * 2) / colors.length;
  return (
    <group position={[0, 0.06, 0.005]}>
      {colors.map((c, i) => (
        <mesh key={i} rotation={[0, 0, i * seg]}>
          <circleGeometry args={[0.38, 12, 0, seg]} />
          <meshBasicMaterial color={c} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.002]}>
        <circleGeometry args={[0.11, 16]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

export function TileMesh({ tile, ownership, ownerColor, canBusClick, onSelectTile }: TileMeshProps) {
  const [hovered, setHovered] = useState(false);
  const tileGroupRef = useRef<THREE.Group>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  const [x, , z] = getTileWorldPos(tile.id);
  const rotY = getTileRotationY(tile.id);
  const [inX, inZ] = getTileInwardDir(tile.id);
  const isCorner = tile.type === 'Start' || tile.type === 'Jail' || tile.type === 'Bus' || tile.type === 'Visit';
  const isWheelTile = tile.type === 'Chance' || tile.type === 'Chest';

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
        mat.emissiveIntensity = glow * 0.45;
      } else if (hovered) {
        mat.emissive.set('#38bdf8');
        mat.emissiveIntensity = 0.16;
      } else {
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    }
  });

  // Khi ô đã có chủ -> nhuộm màu nhạt giống Business Tour!
  const tileSurfaceColor = useMemo(() => {
    if (ownership?.mortgaged) return '#cbd5e1';
    if (isCorner) return tile.color;
    if (ownerColor) {
      const c = new THREE.Color(ownerColor);
      c.lerp(new THREE.Color('#ffffff'), 0.68);
      return `#${c.getHexString()}`;
    }
    return '#fdfbf7';
  }, [ownership?.mortgaged, isCorner, tile.color, ownerColor]);

  // Giá hiển thị trên dải ngoài: nếu đã có chủ thì hiện phí tham quan hiện tại, chưa có chủ hiện giá mua
  const stripLabel = useMemo(() => {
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
      {/* Khối nền ô trắng sáng bo cạnh sạch sẽ */}
      <mesh ref={pulseRef} position={[0, 0.08, 0]} receiveShadow castShadow>
        <boxGeometry args={[TILE_SIZE - 0.05, 0.16, TILE_SIZE - 0.05]} />
        <meshStandardMaterial
          color={tileSurfaceColor}
          roughness={0.48}
          emissive={canBusClick ? '#facc15' : hovered ? '#38bdf8' : '#000000'}
          emissiveIntensity={canBusClick ? 0.55 : hovered ? 0.16 : 0}
        />
      </mesh>

      {/* Dải màu nhóm ở mép trong */}
      {!isCorner && (
        <mesh position={[inX * 0.56, 0.172, inZ * 0.56]} rotation={[0, rotY, 0]}>
          <boxGeometry args={[TILE_SIZE - 0.06, 0.024, 0.2]} />
          <meshStandardMaterial color={tile.color} roughness={0.35} />
        </mesh>
      )}

      {/* Dải GIÁ TIỀN chạy dọc mép NGOÀI từng ô (Business Tour Price Strip!) */}
      {!isCorner && stripLabel && (
        <mesh position={[-inX * 0.52, 0.168, -inZ * 0.52]} rotation={[0, rotY, 0]}>
          <boxGeometry args={[TILE_SIZE - 0.06, 0.02, 0.3]} />
          <meshStandardMaterial color={ownership ? '#fef08a' : '#f1e7d3'} roughness={0.5} />
        </mesh>
      )}

      {/* Nội dung trên mặt ô: Biểu tượng địa danh + Tên + Giá mép ngoài */}
      <group position={[0, 0.175, 0]} rotation={[-Math.PI / 2, 0, rotY]}>
        {/* Ảnh biểu tượng địa danh thật */}
        {tile.landmarkImage && (
          <Suspense fallback={null}>
            <LandmarkDecal src={tile.landmarkImage} hasBuilding={Boolean(ownership)} />
          </Suspense>
        )}

        {/* Vòng quay cầu vồng cho Cơ Hội / Khí Vận */}
        {isWheelTile && <RainbowWheelDisc />}

        {/* Tên tỉnh / ô */}
        <Text
          position={[0, isCorner ? 0.16 : -0.31, 0.01]}
          fontSize={isCorner ? 0.17 : 0.12}
          fontWeight={800}
          maxWidth={1.25}
          textAlign="center"
          color={isCorner ? '#ffffff' : '#0f172a'}
          anchorX="center"
          anchorY="middle"
          outlineWidth={isCorner ? 0.014 : 0.008}
          outlineColor={isCorner ? '#000000' : '#ffffff'}
        >
          {tile.name.toUpperCase()}
        </Text>

        {/* Giá / Phí ở mép ngoài */}
        {!isCorner && stripLabel && (
          <Text
            position={[0, -0.52, 0.012]}
            fontSize={0.145}
            fontWeight={900}
            color={ownership ? '#b91c1c' : '#1e293b'}
            anchorX="center"
            anchorY="middle"
          >
            {stripLabel}
          </Text>
        )}

        {/* Chú thích 4 ô góc */}
        {tile.id === 1 && (
          <Text position={[0, -0.2, 0.01]} fontSize={0.13} fontWeight={800} color="#fef08a" anchorX="center" anchorY="middle">
            +2 TỶ
          </Text>
        )}
        {tile.id === 9 && (
          <Text position={[0, -0.2, 0.01]} fontSize={0.11} fontWeight={700} color="#fde68a" anchorX="center" anchorY="middle">
            GIỮ 2 LƯỢT
          </Text>
        )}
        {tile.id === 17 && (
          <Text position={[0, -0.2, 0.01]} fontSize={0.11} fontWeight={700} color="#e0f2fe" anchorX="center" anchorY="middle">
            ĐI BẤT KỲ Ô
          </Text>
        )}
      </group>

      {/* Tòa nhà 4 cấp kiến trúc hoặc Đảo Resort 3D đặt sát mép trong để không đè icon địa danh */}
      {ownership && ownerColor && (tile.type === 'City' || tile.type === 'Resort') && (
        <BuildingMesh
          type={tile.type}
          floors={ownership.floors}
          ownerColor={ownerColor}
          mortgaged={ownership.mortgaged}
          position={[inX * 0.5, 0.17, inZ * 0.5]}
          rotationY={rotY}
        />
      )}
    </group>
  );
}
