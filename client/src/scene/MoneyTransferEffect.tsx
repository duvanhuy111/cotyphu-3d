import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTileWorldPos } from './boardCoords';
import { getSharedBillMaterials, getWealthPileWorldPos } from './WealthPile';

export interface MoneyTransferAnim {
  id: number;
  fromSlot: number | 'bank'; // 'bank' = tâm bàn cờ
  toSlot: number | 'bank' | { tileId: number };
  amountMillion: number;
  startedAt: number;
}

interface MoneyTransferEffectProps {
  transfers: MoneyTransferAnim[];
}

function resolveAnchor(target: number | 'bank' | { tileId: number }): THREE.Vector3 {
  if (target === 'bank') return new THREE.Vector3(0, 0.7, 0);
  if (typeof target === 'number') {
    const [x, y, z] = getWealthPileWorldPos(target);
    return new THREE.Vector3(x, y, z);
  }
  const [tx, , tz] = getTileWorldPos(target.tileId);
  return new THREE.Vector3(tx, 0.5, tz);
}

function FlyingBundle({
  start,
  end,
  startedAt,
  delayMs,
  lateralOffset,
  materials,
}: {
  start: THREE.Vector3;
  end: THREE.Vector3;
  startedAt: number;
  delayMs: number;
  lateralOffset: number;
  materials: THREE.MeshStandardMaterial[];
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const durationSec = 0.85;

  useFrame(() => {
    if (!meshRef.current) return;
    const elapsed = (performance.now() - startedAt - delayMs) / 1000;
    if (elapsed < 0 || elapsed > durationSec) {
      meshRef.current.visible = false;
      return;
    }

    meshRef.current.visible = true;
    const t = elapsed / durationSec;
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const x = THREE.MathUtils.lerp(start.x, end.x, ease) + Math.sin(t * Math.PI) * lateralOffset;
    const z = THREE.MathUtils.lerp(start.z, end.z, ease) + Math.sin(t * Math.PI) * (lateralOffset * 0.6);
    const arcHeight = 2.6 + Math.abs(lateralOffset) * 0.6;
    const y = THREE.MathUtils.lerp(start.y, end.y, ease) + Math.sin(t * Math.PI) * arcHeight;

    meshRef.current.position.set(x, y, z);
    meshRef.current.rotation.set(t * Math.PI * 3, t * Math.PI * 4, t * Math.PI * 2);

    const scale = Math.sin(t * Math.PI) * 0.55 + 0.65;
    meshRef.current.scale.setScalar(scale);
  });

  return (
    <mesh ref={meshRef} visible={false} material={materials} castShadow>
      <boxGeometry args={[0.72, 0.13, 0.36]} />
    </mesh>
  );
}

/**
 * Hiệu ứng đàn xấp tiền xanh bay vòng cung 3D khi qua Xuất Phát, mua đất, xây tầng hoặc trả phí tham quan!
 */
export function MoneyTransferEffect({ transfers = [] }: MoneyTransferEffectProps) {
  const billMaterials = useMemo(() => getSharedBillMaterials(), []);
  if (!Array.isArray(transfers) || transfers.length === 0) return null;

  return (
    <group>
      {transfers.map((tr) => {
        const start = resolveAnchor(tr.fromSlot);
        const end = resolveAnchor(tr.toSlot);
        // Số xấp tiền bay tỷ lệ với số tiền (3..8 xấp)
        const count = Math.max(3, Math.min(8, Math.ceil(tr.amountMillion / 800)));

        return (
          <group key={tr.id}>
            {Array.from({ length: count }).map((_, i) => (
              <FlyingBundle
                key={i}
                start={start}
                end={end}
                startedAt={tr.startedAt}
                delayMs={i * 75}
                lateralOffset={(i - (count - 1) / 2) * 0.38}
                materials={billMaterials}
              />
            ))}
          </group>
        );
      })}
    </group>
  );
}
