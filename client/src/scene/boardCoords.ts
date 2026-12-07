import { TILE_MAP } from '../data/boardTiles';

/** Bề ngang 1 ô dọc theo cạnh bàn cờ */
export const TILE_W = 1.4;
/** Chiều sâu 1 ô (từ mép ngoài vào lòng bàn) – ô chữ nhật dài như ZingPlay */
export const TILE_D = 2.1;
/** Độ dày (chiều cao) khối ô */
export const TILE_H = 0.42;
/** Giữ tên cũ cho các chỗ còn dùng */
export const TILE_SIZE = TILE_W;

export const CENTER_SPAN = TILE_W * 7; // 9.8
const HALF = CENTER_SPAN / 2 + TILE_D; // 7.0
export const BOARD_SPAN = HALF * 2; // 14.0

/** Toạ độ trục cho chỉ số hàng/cột 1..9 (1 và 9 là 2 cạnh ngoài có ô sâu) */
function axis(i: number): number {
  if (i <= 1) return -(CENTER_SPAN / 2 + TILE_D / 2);
  if (i >= 9) return CENTER_SPAN / 2 + TILE_D / 2;
  return (i - 5) * TILE_W;
}

export function getTileWorldPos(tileId: number): [number, number, number] {
  const tile = TILE_MAP[tileId];
  if (!tile) return [0, 0, 0];
  return [axis(tile.col), 0, axis(tile.row)];
}

/** Kích thước mặt ô [theo trục x, theo trục z] */
export function getTileFootprint(tileId: number): [number, number] {
  const tile = TILE_MAP[tileId];
  if (!tile) return [TILE_W, TILE_W];
  const sx = tile.col === 1 || tile.col === 9 ? TILE_D : TILE_W;
  const sz = tile.row === 1 || tile.row === 9 ? TILE_D : TILE_W;
  return [sx, sz];
}

/**
 * Vector hướng vào tâm bàn cờ (dùng để đặt nhà ở mép trong của ô).
 */
export function getTileInwardDir(tileId: number): [number, number] {
  const tile = TILE_MAP[tileId];
  if (!tile) return [0, 0];
  if (tile.row === 9 && tile.col > 1 && tile.col < 9) return [0, -1]; // Cạnh dưới -> hướng lên (-z)
  if (tile.col === 1 && tile.row > 1 && tile.row < 9) return [1, 0];  // Cạnh trái -> hướng phải (+x)
  if (tile.row === 1 && tile.col > 1 && tile.col < 9) return [0, 1];  // Cạnh trên -> hướng xuống (+z)
  if (tile.col === 9 && tile.row > 1 && tile.row < 9) return [-1, 0]; // Cạnh phải -> hướng trái (-x)
  return [0, 0];
}

/**
 * Góc xoay mặt chữ của ô (radian quanh trục Y) để đọc thuận mắt.
 */
export function getTileRotationY(tileId: number): number {
  const tile = TILE_MAP[tileId];
  if (!tile) return 0;
  if (tile.row === 9) return 0;
  if (tile.col === 1) return -Math.PI / 2;
  if (tile.row === 1) return Math.PI;
  if (tile.col === 9) return Math.PI / 2;
  return 0;
}

/**
 * Vị trí đứng của quân cờ trên ô: lệch ra phía mép ngoài để nhà (mép trong) không che,
 * nhiều người cùng ô thì dàn hàng ngang.
 */
export function getPawnSlotOffset(slotIndex: number, totalOnTile: number, tileId?: number): [number, number] {
  const [inX, inZ] = tileId ? getTileInwardDir(tileId) : [0, 0];
  const out = -0.32;
  const baseX = inX * out;
  const baseZ = inZ * out;
  if (totalOnTile <= 1) return [baseX, baseZ];
  // Trục dọc theo cạnh (vuông góc hướng vào trong)
  const alongX = inZ !== 0 ? 1 : 0;
  const alongZ = inX !== 0 ? 1 : 0;
  const spread = [-0.42, 0.42, -0.14, 0.14];
  const depth = [0, 0, 0.42, 0.42];
  const i = slotIndex % 4;
  if (inX === 0 && inZ === 0) {
    const offsets: [number, number][] = [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]];
    return offsets[i];
  }
  return [baseX + alongX * spread[i] + inX * depth[i], baseZ + alongZ * spread[i] + inZ * depth[i]];
}
