export interface BoardTileMeta {
  id: number;
  name: string;
  type: 'Start' | 'City' | 'Resort' | 'Chance' | 'Chest' | 'Tax' | 'Jail' | 'Bus' | 'Visit';
  group?: string;
  color: string;
  buyPrice?: number;
  mortgage?: number;
  fees?: number[];
  landmarkImage?: string;
  landmarkLabel?: string;
  row: number; // 1..9 (Grid 9x9 cho bàn 32 ô)
  col: number; // 1..9
}

export interface CharacterPreset {
  id: string;
  name: string;
  /** Thẻ nhân vật (có nền tranh) cho phòng chờ & khung góc */
  image: string;
  /** Nhân vật đã tách nền, làm quân cờ đứng trên bàn */
  token: string;
  color: string;
  borderHex: string;
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  { id: 'char_1', name: 'Annette', image: '/characters/char_1.webp', token: '/characters/token_1.webp', color: '#0ea5e9', borderHex: '#0284c7' },
  { id: 'char_2', name: 'Helen',   image: '/characters/char_2.webp', token: '/characters/token_2.webp', color: '#eab308', borderHex: '#ca8a04' },
  { id: 'char_3', name: 'Verra',   image: '/characters/char_3.webp', token: '/characters/token_3.webp', color: '#ec4899', borderHex: '#db2777' },
  { id: 'char_4', name: 'Natalya', image: '/characters/char_4.webp', token: '/characters/token_4.webp', color: '#22c55e', borderHex: '#16a34a' },
];

export function getCharacterForSlot(slotIndex: number): CharacterPreset {
  return CHARACTER_PRESETS[slotIndex % CHARACTER_PRESETS.length];
}

/** Nhân vật người chơi đã chọn (lưu ở player.avatar = 'char_x'); nếu chưa có thì theo thứ tự ghế. */
export function getCharacterForPlayer(
  player: { avatar?: string } | undefined,
  fallbackSlot: number,
): CharacterPreset {
  return CHARACTER_PRESETS.find((c) => c.id === player?.avatar) ?? getCharacterForSlot(fallbackSlot);
}

export const BOARD_TILES: BoardTileMeta[] = [
  // Cạnh dưới: Ô 01 -> Ô 09 (row 9, col 9 -> 1)
  { id: 1,  name: 'XUẤT PHÁT',   type: 'Start',  color: '#16a34a', row: 9, col: 9 },
  { id: 2,  name: 'Thanh Hóa',   type: 'City',   group: 'Xanh lá',    color: '#22c55e', buyPrice: 6000,  mortgage: 3000, fees: [1200, 1500, 1800, 2100], landmarkImage: '/landmarks/tile_02.png', landmarkLabel: 'Thành Nhà Hồ', row: 9, col: 8 },
  { id: 3,  name: 'CƠ HỘI',      type: 'Chance', color: '#16a34a', row: 9, col: 7 },
  { id: 4,  name: 'Đà Nẵng',     type: 'City',   group: 'Xanh lá',    color: '#22c55e', buyPrice: 7000,  mortgage: 3500, fees: [1400, 1800, 2100, 2500], landmarkImage: '/landmarks/tile_04.png', landmarkLabel: 'Cầu Rồng Đà Nẵng', row: 9, col: 6 },
  { id: 5,  name: 'Sầm Sơn',     type: 'Resort', group: 'Nghỉ dưỡng', color: '#0284c7', buyPrice: 2000,  mortgage: 1000, fees: [500, 1000, 2000],        landmarkImage: '/landmarks/tile_05.png', landmarkLabel: 'Biển Sầm Sơn', row: 9, col: 5 },
  { id: 6,  name: 'Lạng Sơn',    type: 'City',   group: 'Đỏ cam',     color: '#ea580c', buyPrice: 3000,  mortgage: 1500, fees: [600, 800, 900, 1100],    landmarkImage: '/landmarks/tile_06.png', landmarkLabel: 'Cửa khẩu Hữu Nghị', row: 9, col: 4 },
  { id: 7,  name: 'Đà Lạt',      type: 'City',   group: 'Đỏ cam',     color: '#ea580c', buyPrice: 5000,  mortgage: 2500, fees: [1000, 1300, 1500, 1800], landmarkImage: '/landmarks/tile_07.png', landmarkLabel: 'Nhà thờ Con Gà', row: 9, col: 3 },
  { id: 8,  name: 'Hà Nội',      type: 'City',   group: 'Đỏ cam',     color: '#ea580c', buyPrice: 10000, mortgage: 5000, fees: [2000, 2500, 3000, 3500], landmarkImage: '/landmarks/tile_08.png', landmarkLabel: 'Chùa Một Cột', row: 9, col: 2 },
  { id: 9,  name: 'VÀO TÙ',      type: 'Jail',   color: '#1e3a8a', row: 9, col: 1 },

  // Cạnh trái: Ô 10 -> Ô 17 (col 1, row 8 -> 1)
  { id: 10, name: 'Nha Trang',   type: 'City',   group: 'Vàng',       color: '#eab308', buyPrice: 5000,  mortgage: 2500, fees: [1000, 1300, 1500, 1800], landmarkImage: '/landmarks/tile_10.png', landmarkLabel: 'Tháp Bà Ponagar', row: 8, col: 1 },
  { id: 11, name: 'T.T. Huế',    type: 'City',   group: 'Vàng',       color: '#eab308', buyPrice: 6000,  mortgage: 3000, fees: [1200, 1500, 1800, 2100], landmarkImage: '/landmarks/tile_11.png', landmarkLabel: 'Ngọ Môn Đại Nội', row: 7, col: 1 },
  { id: 12, name: 'Hội An',      type: 'City',   group: 'Vàng',       color: '#eab308', buyPrice: 5000,  mortgage: 2500, fees: [1000, 1300, 1500, 1800], landmarkImage: '/landmarks/tile_12.png', landmarkLabel: 'Chùa Cầu Hội An', row: 6, col: 1 },
  { id: 13, name: 'KHÍ VẬN',     type: 'Chest',  color: '#f97316', row: 5, col: 1 },
  { id: 14, name: 'Tây Ninh',    type: 'City',   group: 'Xanh dương', color: '#2563eb', buyPrice: 3000,  mortgage: 1500, fees: [600, 800, 900, 1100],    landmarkImage: '/landmarks/tile_14.png', landmarkLabel: 'Tòa Thánh Tây Ninh', row: 4, col: 1 },
  { id: 15, name: 'Điện Biên',   type: 'City',   group: 'Xanh dương', color: '#2563eb', buyPrice: 3000,  mortgage: 1500, fees: [600, 800, 900, 1100],    landmarkImage: '/landmarks/tile_15.png', landmarkLabel: 'Tượng đài Điện Biên Phủ', row: 3, col: 1 },
  { id: 16, name: 'Vũng Tàu',    type: 'Resort', group: 'Nghỉ dưỡng', color: '#0284c7', buyPrice: 2000,  mortgage: 1000, fees: [500, 1000, 2000],        landmarkImage: '/landmarks/tile_16.png', landmarkLabel: 'Hải đăng & Biển Vũng Tàu', row: 2, col: 1 },
  { id: 17, name: 'BẾN XE',      type: 'Bus',    color: '#0369a1', row: 1, col: 1 },

  // Cạnh trên: Ô 18 -> Ô 25 (row 1, col 2 -> 9)
  { id: 18, name: 'Bình Dương',  type: 'City',   group: 'Tím',        color: '#9333ea', buyPrice: 4000,  mortgage: 2000, fees: [800, 1000, 1200, 1400],  landmarkImage: '/landmarks/tile_18.png', landmarkLabel: 'Thành phố mới Bình Dương', row: 1, col: 2 },
  { id: 19, name: 'Phú Quốc',    type: 'Resort', group: 'Nghỉ dưỡng', color: '#0284c7', buyPrice: 2000,  mortgage: 1000, fees: [500, 1000, 2000],        landmarkImage: '/landmarks/tile_19.png', landmarkLabel: 'Đảo Ngọc Phú Quốc', row: 1, col: 3 },
  { id: 20, name: 'Thái Bình',   type: 'City',   group: 'Tím',        color: '#9333ea', buyPrice: 4000,  mortgage: 2000, fees: [800, 1000, 1200, 1400],  landmarkImage: '/landmarks/tile_20.png', landmarkLabel: 'Chùa Keo Thái Bình', row: 1, col: 4 },
  { id: 21, name: 'CƠ HỘI',      type: 'Chance', color: '#16a34a', row: 1, col: 5 },
  { id: 22, name: 'Hải Phòng',   type: 'City',   group: 'Xanh ngọc',  color: '#0d9488', buyPrice: 7000,  mortgage: 3500, fees: [1400, 1800, 2100, 2500], landmarkImage: '/landmarks/tile_22.png', landmarkLabel: 'Nhà hát Lớn Hải Phòng', row: 1, col: 6 },
  { id: 23, name: 'Sapa',        type: 'City',   group: 'Xanh ngọc',  color: '#0d9488', buyPrice: 4000,  mortgage: 2000, fees: [800, 1000, 1200, 1400],  landmarkImage: '/landmarks/tile_23.png', landmarkLabel: 'Đỉnh Fansipan & Ruộng bậc thang', row: 1, col: 7 },
  { id: 24, name: 'Pleiku',      type: 'City',   group: 'Xanh ngọc',  color: '#0d9488', buyPrice: 3000,  mortgage: 1500, fees: [600, 800, 900, 1100],    landmarkImage: '/landmarks/tile_24.png', landmarkLabel: 'Nhà Rông & Biển Hồ', row: 1, col: 8 },
  { id: 25, name: 'THĂM TÙ',     type: 'Visit',  color: '#f59e0b', row: 1, col: 9 },

  // Cạnh phải: Ô 26 -> Ô 32 (col 9, row 2 -> 8)
  { id: 26, name: 'Hòa Bình',    type: 'City',   group: 'Hồng đậm',   color: '#db2777', buyPrice: 3000,  mortgage: 1500, fees: [600, 800, 900, 1100],    landmarkImage: '/landmarks/tile_26.png', landmarkLabel: 'Thủy điện Hòa Bình', row: 2, col: 9 },
  { id: 27, name: 'Cần Thơ',     type: 'City',   group: 'Hồng đậm',   color: '#db2777', buyPrice: 7000,  mortgage: 3500, fees: [1400, 1800, 2100, 2500], landmarkImage: '/landmarks/tile_27.png', landmarkLabel: 'Chợ nổi Cái Răng', row: 3, col: 9 },
  { id: 28, name: 'Nghệ An',     type: 'City',   group: 'Hồng đậm',   color: '#db2777', buyPrice: 6000,  mortgage: 3000, fees: [1200, 1500, 1800, 2100], landmarkImage: '/landmarks/tile_28.png', landmarkLabel: 'Làng Sen Quê Bác', row: 4, col: 9 },
  { id: 29, name: 'KHÍ VẬN',     type: 'Chest',  color: '#f97316', row: 5, col: 9 },
  { id: 30, name: 'Cà Mau',      type: 'City',   group: 'Nâu',        color: '#92400e', buyPrice: 3000,  mortgage: 1500, fees: [600, 800, 900, 1100],    landmarkImage: '/landmarks/tile_30.png', landmarkLabel: 'Mũi Cà Mau', row: 6, col: 9 },
  { id: 31, name: 'Hồ Chí Minh', type: 'City',   group: 'Nâu',        color: '#92400e', buyPrice: 10000, mortgage: 5000, fees: [2000, 2500, 3000, 3500], landmarkImage: '/landmarks/tile_31.png', landmarkLabel: 'Chợ Bến Thành & Landmark 81', row: 7, col: 9 },
  { id: 32, name: 'THUẾ',        type: 'Tax',    color: '#dc2626', row: 8, col: 9 },
];

export const TILE_MAP: Record<number, BoardTileMeta> = Object.fromEntries(
  BOARD_TILES.map((t) => [t.id, t])
);
