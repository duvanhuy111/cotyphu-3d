export interface HouseRules {
  startingMoneyMillion: number;
  passStartRewardMillion: number;
  doubleOnExactStart: boolean;
  upgradeMode: 'StandardVietnamBoard' | 'ColorGroupMonopoly';
  enableTrollCards: boolean;
  timeLimitMinutes: number;
  turnTimeoutSeconds: number;
}

export interface PlayerDto {
  id: string;
  name: string;
  avatar: string;
  token: string;
  color: string;
  isReady: boolean;
  isConnected: boolean;
  moneyMillion: number;
  position: number;
  inJail: boolean;
  jailTurnsLeft: number;
  jailFreeCards: number;
  feeShields: number;
  skipNextTurn: boolean;
  isBankrupt: boolean;
}

export interface OwnershipDto {
  tileId: number;
  ownerId: string;
  floors: number;
  mortgaged: boolean;
}

export interface PendingDebt {
  debtorId: string;
  creditorId: string | null;
  amountMillion: number;
  reason: string;
}

export interface PendingCardPick {
  playerId: string;
  deck: 'Chance' | 'Chest' | 'Troll';
  cardCount: number;
}

export interface GameStateDto {
  roomCode: string;
  hostPlayerId: string;
  version: number;
  phase:
    | 'Lobby'
    | 'OrderRoll'
    | 'WaitRoll'
    | 'Moving'
    | 'ResolveTile'
    | 'WaitBuy'
    | 'WaitUpgrade'
    | 'WaitBus'
    | 'WaitCardPick'
    | 'PayDebt'
    | 'PostAction'
    | 'GameOver';
  rules: HouseRules;
  players: PlayerDto[];
  ownerships: OwnershipDto[];
  currentPlayerIndex: number;
  currentPlayerId: string | null;
  doublesCount: number;
  canRollAgain: boolean;
  lastDice: number[] | null;
  pendingDebt: PendingDebt | null;
  pendingCardPick: PendingCardPick | null;
  winnerPlayerId: string | null;
  turnDeadlineUtc: string | null;
  /** Tung xúc xắc chọn người đi trước: playerId -> [d1, d2] */
  orderDice?: Record<string, number[]>;
  /** Người chơi còn việc phải tự quyết (vd chuộc đất) nên server KHÔNG tự qua lượt */
  awaitingManualEnd?: boolean;
}

export interface GameEvent {
  type: string;
  message: string;
  data?: Record<string, unknown>;
}

export interface JoinRoomResponse {
  success: boolean;
  error?: string;
  roomCode?: string;
  playerId?: string;
  sessionId?: string;
  state?: GameStateDto;
}

export function formatMoney(million: number): string {
  if (million === 0) return '0 đ';
  if (Math.abs(million) < 1000) return `${million} Tr`;
  const ty = million / 1000;
  return Number.isInteger(ty) ? `${ty} Tỷ` : `${ty.toFixed(1)} Tỷ`;
}
