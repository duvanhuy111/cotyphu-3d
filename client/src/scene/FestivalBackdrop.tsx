import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Mây bồng bềnh dưới gầm bàn cờ + Đèn trời Hội An bay lơ lửng (phong cách Đêm Lễ Hội Ảnh 2).
 */
export function FestivalBackdrop() {
  const lanternsRef = useRef<THREE.Group>(null);

  const clouds = useMemo(() => {
    const list: { pos: [number, number, number]; scale: number }[] = [];
    // Vòng mây mềm ôm dưới 4 cạnh bàn cờ
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const radius = 8.4 + (i % 3) * 0.9;
      list.push({
        pos: [Math.cos(angle) * radius, -1.35 - (i % 2) * 0.35, Math.sin(angle) * radius],
        scale: 1.45 + (i % 4) * 0.38,
      });
    }
    return list;
  }, []);

  const lanterns = useMemo(() => {
    return Array.from({ length: 14 }).map((_, i) => {
      const angle = (i / 14) * Math.PI * 2 + 0.25;
      const radius = 9.2 + (i % 4) * 1.4;
      return {
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        baseY: -0.6 + (i % 5) * 1.15,
        speed: 0.35 + (i % 3) * 0.14,
        phase: i * 1.3,
      };
    });
  }, []);

  useFrame(({ clock }) => {
    if (!lanternsRef.current) return;
    const t = clock.getElapsedTime();
    lanternsRef.current.children.forEach((child, i) => {
      const l = lanterns[i];
      if (!l) return;
      child.position.y = l.baseY + Math.sin(t * l.speed + l.phase) * 0.75;
      child.position.x = l.x + Math.cos(t * 0.4 + l.phase) * 0.25;
    });
  });

  return (
    <group>
      {/* Vòng mây tím-xanh bồng bềnh dưới bàn cờ */}
      {clouds.map((c, idx) => (
        <mesh key={idx} position={c.pos} scale={[c.scale * 1.25, c.scale * 0.55, c.scale]}>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial color="#6d59a8" emissive="#3b2874" emissiveIntensity={0.35} roughness={0.95} transparent opacity={0.72} />
        </mesh>
      ))}

      {/* Đèn trời Hội An cam vàng phát sáng trôi nhẹ xung quanh */}
      <group ref={lanternsRef}>
        {lanterns.map((l, idx) => (
          <group key={idx} position={[l.x, l.baseY, l.z]}>
            <mesh>
              <cylinderGeometry args={[0.18, 0.13, 0.32, 8]} />
              <meshStandardMaterial
                color="#fb923c"
                emissive="#f97316"
                emissiveIntensity={1.6}
                roughness={0.3}
              />
            </mesh>
            <mesh position={[0, -0.14, 0]}>
              <sphereGeometry args={[0.07, 8, 8]} />
              <meshBasicMaterial color="#fef08a" />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
