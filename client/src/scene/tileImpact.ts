const tileImpacts = new Map<number, number>();

/**
 * Kích hoạt hiệu ứng lún xuống rồi nảy đàn hồi khi quân cờ đáp xuống ô `tileId`.
 */
export function triggerTileBounce(tileId: number) {
  tileImpacts.set(tileId, performance.now());
}

/**
 * Tính độ lún theo trục Y và độ lóe sáng ở frame hiện tại (0 re-render React).
 */
export function getTileBounceState(tileId: number): { yOffset: number; glow: number } {
  const startedAt = tileImpacts.get(tileId);
  if (!startedAt) return { yOffset: 0, glow: 0 };

  const elapsed = (performance.now() - startedAt) / 1000;
  if (elapsed >= 0.48) {
    tileImpacts.delete(tileId);
    return { yOffset: 0, glow: 0 };
  }

  // Lún mạnh xuống ~ -0.17 rồi bật nảy đàn hồi nhẹ trở lại 0
  const decay = Math.exp(-elapsed * 5.8);
  const yOffset = -0.28 * Math.sin(elapsed * Math.PI * 5.2) * decay;
  const glow = Math.max(0, 1 - elapsed / 0.32);
  return { yOffset, glow };
}
