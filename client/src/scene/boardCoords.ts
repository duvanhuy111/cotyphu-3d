import { TILE_MAP } from '../data/boardTiles';

export const TILE_SIZE = 1.4;
export const BOARD_SPAN = TILE_SIZE * 9; // 12.6
export const CENTER_SPAN = TILE_SIZE * 7; // 9.8

export function getTileWorldPos(tileId: number): [number, number, number] {
  const tile = TILE_MAP[tileId];
  if (!tile) return [0, 0, 0];
  const x = (tile.col - 5) * TILE_SIZE;
  const z = (tile.row - 5) * TILE_SIZE;
  return [x, 0, z];
}

/**
 * Vector hướng vào tâm bàn cờ (dùng để đặt dải màu và tòa nhà ở mép trong của ô).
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
 * Độ lệch nhỏ khi nhiều quân cờ đứng cùng 1 ô (tối đa 4 người).
 */
export function getPawnSlotOffset(slotIndex: number, totalOnTile: number): [number, number] {
  if (totalOnTile <= 1) return [0, 0];
  const offsets: [number, number][] = [
    [-0.26, -0.22],
    [0.26, -0.22],
    [-0.26, 0.24],
    [0.26, 0.24],
  ];
  return offsets[slotIndex % offsets.length];
}
