import { create } from 'zustand';
import { TILE_MAP } from '../data/boardTiles';
import { gameClient, type CharacterSwapRequest } from '../services/signalrClient';
import { voiceService } from '../services/voiceService';
import { soundService, type SfxKind } from '../services/soundService';
import type { MoneyTransferAnim } from '../scene/MoneyTransferEffect';
import { formatMoney, type GameEvent, type GameStateDto, type HouseRules } from '../types/game';

export interface DrawnCardPopup {
  deck: string;
  title: string;
  description: string;
  chosenIndex: number;
  cardCount: number;
}

interface FloatingEmoji {
  id: number;
  playerId: string;
  emoji: string;
}

interface GameStore {
  connected: boolean;
  playerName: string;
  playerId: string | null;
  sessionId: string | null;
  roomCode: string | null;
  gameState: GameStateDto | null;
  eventLog: GameEvent[];
  errorToast: string | null;
  emojis: FloatingEmoji[];
  drawnCard: DrawnCardPopup | null;
  soundEnabled: boolean;
  bgmEnabled: boolean;
  bgmVolume: number;
  voiceAnnouncerEnabled: boolean;
  autoFollowCamera: boolean;
  rollSeq: number;
  /** Các ô quân cờ sẽ đi qua sau lần tung xúc xắc gần nhất (đánh số 1..N) */
  movePath: number[];
  moneyTransfers: MoneyTransferAnim[];
  /** Lời đề nghị đổi nhân vật người khác gửi tới mình (đang chờ trả lời) */
  characterSwapRequest: CharacterSwapRequest | null;

  // Voice Chat state
  voiceJoined: boolean;
  voiceMicMuted: boolean;
  voiceDeafened: boolean;
  voicePeers: string[];
  voiceConnectedPeers: string[];
  voiceMutedByMe: Record<string, boolean>;
  remoteMutedMap: Record<string, boolean>;
  speakingMap: Record<string, boolean>;

  setPlayerName: (name: string) => void;
  clearError: () => void;
  dismissCard: () => void;
  toggleSound: () => void;
  toggleBgm: () => void;
  setBgmVolume: (v: number) => void;
  toggleVoiceAnnouncer: () => void;
  toggleAutoFollowCamera: () => void;
  initListeners: () => void;
  tryAutoReconnect: () => Promise<void>;
  createRoom: () => Promise<void>;
  joinRoom: (code: string) => Promise<void>;
  leaveLocal: () => void;
  action: (method: string, ...args: unknown[]) => Promise<void>;
  updateSettings: (rules: HouseRules) => Promise<void>;
  toggleVoiceJoin: () => Promise<void>;
  toggleVoiceMic: () => Promise<void>;
  toggleVoiceDeafen: () => void;
  toggleMutePeer: (peerId: string) => void;
  selectCharacter: (characterId: string) => Promise<void>;
  respondCharacterSwap: (accept: boolean) => Promise<void>;
}

const SS_KEY = 'cotyphu_session_v1';

function saveSession(data: { roomCode: string; playerId: string; sessionId: string; playerName: string }) {
  sessionStorage.setItem(SS_KEY, JSON.stringify(data));
}

function loadSession(): { roomCode: string; playerId: string; sessionId: string; playerName: string } | null {
  try {
    const raw = sessionStorage.getItem(SS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

let listenersBound = false;
let emojiCounter = 1;
let errorTimer: number | undefined;
/** Hiện thông báo lỗi rồi TỰ ẨN sau vài giây (không bao giờ dính mãi trên màn hình) */
function showErrorToast(set: (p: { errorToast: string | null }) => void, message: string, ms = 3500) {
  set({ errorToast: message });
  if (errorTimer) window.clearTimeout(errorTimer);
  errorTimer = window.setTimeout(() => set({ errorToast: null }), ms);
}
let transferCounter = 1;

export const useGameStore = create<GameStore>((set, get) => ({
  connected: false,
  playerName: loadSession()?.playerName ?? '',
  playerId: null,
  sessionId: null,
  roomCode: null,
  gameState: null,
  eventLog: [],
  errorToast: null,
  emojis: [],
  drawnCard: null,
  soundEnabled: true,
  bgmEnabled: true,
  bgmVolume: soundService.bgmVolume,
  voiceAnnouncerEnabled: true,
  autoFollowCamera: true,
  rollSeq: 0,
  movePath: [],
  moneyTransfers: [],
  characterSwapRequest: null,

  voiceJoined: false,
  voiceMicMuted: true,
  voiceDeafened: false,
  voicePeers: [],
  voiceConnectedPeers: [],
  voiceMutedByMe: {},
  remoteMutedMap: {},
  speakingMap: {},

  setPlayerName: (name) => set({ playerName: name }),
  clearError: () => set({ errorToast: null }),
  dismissCard: () => set({ drawnCard: null }),
  toggleSound: () =>
    set((s) => {
      const next = !s.soundEnabled;
      soundService.enabled = next;
      return { soundEnabled: next };
    }),
  toggleBgm: () =>
    set((s) => {
      const next = !s.bgmEnabled;
      soundService.setBgmEnabled(next);
      return { bgmEnabled: next };
    }),
  setBgmVolume: (v) => {
    soundService.setBgmVolume(v);
    set({ bgmVolume: soundService.bgmVolume });
  },
  toggleVoiceAnnouncer: () =>
    set((s) => {
      const next = !s.voiceAnnouncerEnabled;
      soundService.voiceAnnouncerEnabled = next;
      return { voiceAnnouncerEnabled: next };
    }),
  toggleAutoFollowCamera: () => set((s) => ({ autoFollowCamera: !s.autoFollowCamera })),

  initListeners: () => {
    if (listenersBound) return;
    listenersBound = true;

    voiceService.bindSignaling();
    voiceService.onSpeakingChange = (speakingMap) => {
      soundService.setVoiceDucking(Object.values(speakingMap).some(Boolean));
      set({ speakingMap });
    };
    voiceService.onVoiceStateChange = (vs) =>
      set({
        voiceJoined: vs.joined,
        voiceMicMuted: vs.micMuted,
        voiceDeafened: vs.deafened,
        voicePeers: vs.peerIds,
        voiceConnectedPeers: vs.connectedPeerIds,
        voiceMutedByMe: vs.mutedPeers,
      });
    voiceService.onWarning = (message) => {
      set({ errorToast: message });
      setTimeout(() => {
        if (get().errorToast === message) set({ errorToast: null });
      }, 4000);
    };

    gameClient.onVoiceMuteUpdated = ({ playerId, isMuted }) =>
      set((s) => ({ remoteMutedMap: { ...s.remoteMutedMap, [playerId]: isMuted } }));

    gameClient.onConnectionChange = (connected) => set({ connected });
    // Đã rời phòng (roomCode = null) hoặc đang ở phòng khác thì bỏ qua cập nhật của phòng cũ,
    // tránh bị "kéo" ngược lại vào ván đã thoát.
    gameClient.onStateUpdated = (state) => {
      if (get().roomCode !== state.roomCode) return;
      set({ gameState: state });
    };
    gameClient.onEvents = (events) => {
      if (!get().roomCode) return;
      const players = get().gameState?.players ?? [];
      const slotOf = (pid: unknown) => players.findIndex((p) => p.id === String(pid ?? ''));
      const spawnTransfer = (
        fromSlot: number | 'bank',
        toSlot: number | 'bank' | { tileId: number },
        amountMillion: number
      ) => {
        const id = transferCounter++;
        const item: MoneyTransferAnim = { id, fromSlot, toSlot, amountMillion, startedAt: performance.now() };
        set((s) => ({ moneyTransfers: [...s.moneyTransfers, item] }));
        window.setTimeout(() => {
          set((s) => ({ moneyTransfers: s.moneyTransfers.filter((t) => t.id !== id) }));
        }, 1800);
      };

      // Xác định câu đọc giọng nói tiếng Việt phù hợp nhất với sự kiện chính trong lượt
      let spokenText: string | null = null;
      let spokenMood: 'lucky' | 'unlucky' | 'neutral' = 'neutral';
      // Câu đọc thuộc về người chơi nào (chỉ máy của người đó mới đọc); 'all' = mọi người cùng nghe
      let spokenFor: string | null = null;
      const turnPlayerId = get().gameState?.currentPlayerId ?? null;

      // Người chơi này vừa thắng / vừa thua -> phát nhạc riêng thay cho tiếng chuông + giọng đọc
      let resultMusicPlayed = false;
      // Việc làm ngay SAU khi đọc xong lời thông báo (vd phát nhạc thắng)
      let afterSpeech: (() => void) | null = null;
      // Nhạc sự kiện (mp3). Mỗi máy chỉ phát 1 bài ưu tiên cao nhất trong số các bài dành cho mình.
      // audience: 'all' = mọi người cùng nghe; còn lại = chỉ máy của người chơi có id đó nghe.
      const sfxCandidates: { prio: number; kind: SfxKind; audience: string; pick?: number }[] = [];
      const addSfx = (prio: number, kind: SfxKind, audience: string, pick?: number) =>
        sfxCandidates.push({ prio, kind, audience, pick });
      // Nhạc dành cho CẢ PHÒNG: chọn bài theo số tính từ nội dung sự kiện + phiên bản ván,
      // nên mọi máy đều ra cùng 1 bài (vẫn đổi bài giữa các lần).
      const sharedPick = (msg: string) => {
        let h = get().gameState?.version ?? 0;
        for (let i = 0; i < msg.length; i++) h = (h * 31 + msg.charCodeAt(i)) >>> 0;
        return h;
      };
      let pendingDicePath = false;
      for (const ev of events) {
        const d = ev.data ?? {};
        if (ev.type === 'DiceRolled') {
          pendingDicePath = true;
          soundService.playDiceRoll();
          set((s) => ({ rollSeq: s.rollSeq + 1 }));
          if (d.isDouble) {
            spokenText = 'Tuyệt vời! Đổ đôi rồi, chúc mừng bạn được thêm lượt!';
            spokenFor = String(d.playerId ?? turnPlayerId);
            spokenMood = 'lucky';
          }
        } else if (ev.type === 'OrderDiceRolled') {
          soundService.playDiceRoll();
        } else if (ev.type === 'FirstPlayerDecided') {
          soundService.playLuckyFanfare();
          spokenText = ev.message;
          spokenFor = 'all';
          spokenMood = 'lucky';
        } else if (ev.type === 'PlayerMoved') {
          if (pendingDicePath) {
            pendingDicePath = false;
            const from = Number(d.from ?? 0);
            const to = Number(d.to ?? 0);
            const n = (to - from + 32) % 32;
            if (n >= 1 && n <= 12) {
              const path = Array.from({ length: n }, (_, i) => ((from - 1 + i + 1) % 32) + 1);
              set({ movePath: path });
              window.setTimeout(() => {
                if (get().movePath === path) set({ movePath: [] });
              }, n * 200 + 3500);
            }
          }
          const toTile = TILE_MAP[Number(d.to ?? 0)];
          if (toTile?.id === 25) {
            addSfx(60, 'visit', String(d.playerId ?? turnPlayerId));
            spokenText = 'May quá, chỉ là ghé thăm tù thôi, an toàn tuyệt đối!';
            spokenFor = String(d.playerId ?? turnPlayerId);
            spokenMood = 'lucky';
          }
        } else if (ev.type === 'PassedStart') {
          const to = slotOf(d.playerId);
          const amt = Number(d.amount ?? 2000);
          if (to >= 0) spawnTransfer('bank', to, amt);
          spokenText = `Chúc mừng! Đi qua ô Xuất Phát, nhận ngay ${formatMoney(amt)}!`;
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'lucky';
        } else if (ev.type === 'MoneyGained' || ev.type === 'CollectedFromAll') {
          addSfx(30, 'money', 'all', sharedPick(ev.message));
          const to = slotOf(d.playerId);
          const amt = Number(d.amount ?? 1000);
          if (to >= 0) spawnTransfer('bank', to, amt);
        } else if (ev.type === 'BusSelectStarted') {
          soundService.playBusJingle();
          spokenText = 'Chúc mừng! Bạn vào Bến Xe rồi, hãy chọn ô bất kỳ để bay tới nhé!';
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'lucky';
        } else if (ev.type === 'PropertyBought') {
          soundService.playLuckyFanfare();
          const from = slotOf(d.playerId);
          const tileId = Number(d.tileId ?? 0);
          const tName = TILE_MAP[tileId]?.name ?? 'ô đất mới';
          if (from >= 0 && tileId > 0) spawnTransfer(from, { tileId }, Number(d.price ?? 3000));
          spokenText = `Chúc mừng! Đã sở hữu thành công ${tName}!`;
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'lucky';
        } else if (ev.type === 'FloorUpgraded') {
          soundService.playLuckyFanfare();
          const from = slotOf(d.playerId);
          const tileId = Number(d.tileId ?? 0);
          const tName = TILE_MAP[tileId]?.name ?? 'địa danh';
          if (from >= 0 && tileId > 0) spawnTransfer(from, { tileId }, 1000);
          spokenText = `Quá đỉnh! Đã nâng lên tầng ${d.floors ?? 2} tại ${tName}!`;
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'lucky';
        } else if (ev.type === 'FeePaid' || ev.type === 'MoneyStolen') {
          addSfx(30, 'money', 'all', sharedPick(ev.message));
          const from = slotOf(d.from);
          const to = slotOf(d.to);
          const amt = Number(d.amount ?? 1000);
          if (from >= 0 && to >= 0) spawnTransfer(from, to, amt);
          spokenText = `Ôi tiếc quá! ${ev.message}`;
          // Trả phí: người trả (người vừa đi vào ô). Thẻ cướp tiền: người rút thẻ.
          spokenFor = String((ev.type === 'MoneyStolen' ? d.to : d.from) ?? turnPlayerId);
          spokenMood = 'unlucky';
        } else if (ev.type === 'TaxPaid') {
          addSfx(50, 'unlucky', 'all', sharedPick(ev.message));
          const from = slotOf(d.playerId);
          const amt = Number(d.amount ?? 1000);
          if (from >= 0) spawnTransfer(from, 'bank', amt);
          spokenText = `Tiếc quá đi mất! Phải nộp ${formatMoney(amt)} tiền thuế rồi!`;
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'unlucky';
        } else if (ev.type === 'BankruptcyWarning') {
          // 1 người chơi khác lên tiếng báo động, cả phòng cùng nghe (cùng 1 bài nhờ số 'track' từ server)
          addSfx(80, 'warn', 'all', Number(d.track ?? 0));
        } else if (ev.type === 'InsufficientFunds') {
          spokenText = 'Ôi toang rồi! Không đủ tiền mặt, hãy cầm cố hoặc bán bớt tầng nhé!';
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'unlucky';
        } else if (ev.type === 'PlayerJailed') {
          addSfx(70, 'jail', String(d.playerId ?? turnPlayerId));
          spokenText = 'Ôi xui quá! Bị đưa vào tù rồi, phải nghỉ hai lượt đi nhé!';
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'unlucky';
        } else if (ev.type === 'PlayerBankrupt') {
          if (String(d.playerId ?? '') === get().playerId) {
            addSfx(100, 'lose', String(d.playerId));
            resultMusicPlayed = true;
          } else {
            soundService.playUnluckyTrombone();
          }
          spokenText = `Thật đáng tiếc! ${ev.message}`;
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'unlucky';
        } else if (ev.type === 'ShieldUsed') {
          soundService.playLuckyFanfare();
          spokenText = 'Quá may mắn! Khiên bảo vệ đã giúp bạn miễn phí tham quan!';
          spokenFor = String(d.playerId ?? turnPlayerId);
          spokenMood = 'lucky';
        } else if (ev.type === 'GameOver') {
          if (String(d.winnerId ?? '') === get().playerId) {
            // Người thắng: thông báo chiến thắng trước, đọc xong thì phát nhạc thắng
            afterSpeech = () => soundService.playResultMusic('win');
          } else if (!resultMusicPlayed) {
            soundService.playVictory();
          }
          spokenText = `Chúc mừng chiến thắng! ${ev.message}`;
          spokenFor = 'all';
          spokenMood = 'lucky';
        } else if (ev.type === 'CardDrawn' && ev.data) {
          const title = String(ev.data.title ?? 'Thẻ bài');
          const description = String(ev.data.description ?? ev.message);
          const descLower = `${title} ${description}`.toLowerCase();
          const isUnluckyByText =
            descLower.includes('nộp') ||
            descLower.includes('phạt') ||
            descLower.includes('vào tù') ||
            descLower.includes('trả ') ||
            descLower.includes('lùi') ||
            descLower.includes('đóng phí') ||
            descLower.includes('đóng quỹ') ||
            descLower.includes('chi phí') ||
            descLower.includes('bao cả hội');
          const isUnluckyCard = typeof ev.data.lucky === 'boolean' ? !ev.data.lucky : isUnluckyByText;

          if (isUnluckyCard) {
            addSfx(50, 'unlucky', 'all', sharedPick(ev.message + title));
            spokenText = `Ôi tiếc quá! ${title}. ${description}`;
            spokenFor = String(d.playerId ?? turnPlayerId);
            spokenMood = 'unlucky';
          } else {
            addSfx(50, 'lucky', 'all', sharedPick(ev.message + title));
            spokenText = `Chúc mừng may mắn! ${title}. ${description}`;
            spokenFor = String(d.playerId ?? turnPlayerId);
            spokenMood = 'lucky';
          }

          const card: DrawnCardPopup = {
            deck: String(ev.data.deck ?? 'Chance'),
            title,
            description,
            chosenIndex: Number(ev.data.chosenIndex ?? 0),
            cardCount: Number(ev.data.cardCount ?? 16),
          };
          set({ drawnCard: card });
          window.setTimeout(() => {
            if (get().drawnCard === card) set({ drawnCard: null });
          }, 6000);
        }
      }

      const myId = get().playerId;
      // Chỉ máy của người chơi gặp sự kiện mới đọc giọng
      const speakNow =
        !!spokenText && !resultMusicPlayed && (spokenFor === 'all' || spokenFor === myId);
      const speak = (after?: () => void) => soundService.speakVietnamese(spokenText ?? '', spokenMood, after);
      // Bài nhạc ưu tiên cao nhất dành cho máy này
      const sfx = sfxCandidates
        .filter((c) => c.audience === 'all' || c.audience === myId)
        .sort((a, b) => b.prio - a.prio)[0];

      if (afterSpeech) {
        // Người thắng: thông báo chiến thắng trước, đọc xong thì phát nhạc thắng
        if (speakNow) speak(afterSpeech);
        else (afterSpeech as () => void)();
      } else if (sfx) {
        // Phát nhạc trước, hết nhạc mới tới lời đọc (nếu có) để không đè lên nhau
        soundService.playSfx(sfx.kind, { pick: sfx.pick, onDone: speakNow ? () => speak() : undefined });
      } else if (speakNow) {
        speak();
      }

      set((s) => ({ eventLog: [...events.reverse(), ...s.eventLog].slice(0, 25) }));
    };
    gameClient.onError = (message) => {
      showErrorToast(set, message);
    };
    gameClient.onEmoji = ({ playerId, emoji }) => {
      const id = emojiCounter++;
      set((s) => ({ emojis: [...s.emojis, { id, playerId, emoji }] }));
      setTimeout(() => set((s) => ({ emojis: s.emojis.filter((e) => e.id !== id) })), 2200);
    };
    gameClient.onKicked = (message) => {
      void voiceService.leave();
      sessionStorage.removeItem(SS_KEY);
      set({ roomCode: null, playerId: null, sessionId: null, gameState: null, eventLog: [], drawnCard: null });
      showErrorToast(set, message, 5000);
    };
    gameClient.onCharacterSwapRequested = (req) => {
      set({ characterSwapRequest: req });
    };
    gameClient.onCharacterSwapResult = ({ accepted, byName }) => {
      showErrorToast(
        set,
        accepted ? `🎉 ${byName} đã đồng ý đổi nhân vật với bạn!` : `${byName} không muốn đổi nhân vật.`,
        3500
      );
    };
    gameClient.onReconnected = () => {
      void get().tryAutoReconnect();
    };
  },

  tryAutoReconnect: async () => {
    const saved = loadSession();
    if (!saved) return;
    try {
      const res = await gameClient.joinRoom(saved.roomCode, saved.playerName, 'avatar1', saved.sessionId);
      if (res.success && res.state && res.playerId && res.roomCode && res.sessionId) {
        set({
          playerName: saved.playerName,
          playerId: res.playerId,
          sessionId: res.sessionId,
          roomCode: res.roomCode,
          gameState: res.state,
          errorToast: null,
        });
      } else {
        // Phòng không còn / đã bị mời ra -> bỏ phiên cũ, về sảnh, không báo lỗi
        sessionStorage.removeItem(SS_KEY);
        set({ roomCode: null, playerId: null, sessionId: null, gameState: null });
      }
    } catch {
      // Server có thể đã restart, bỏ qua session cũ
      sessionStorage.removeItem(SS_KEY);
    }
  },

  createRoom: async () => {
    const name = get().playerName.trim() || 'Chủ phòng';
    try {
      const res = await gameClient.createRoom(name);
      if (!res.success || !res.roomCode || !res.playerId || !res.sessionId || !res.state) {
        showErrorToast(set, res.error ?? 'Không tạo được phòng.');
        return;
      }
      saveSession({ roomCode: res.roomCode, playerId: res.playerId, sessionId: res.sessionId, playerName: name });
      set({
        playerName: name,
        roomCode: res.roomCode,
        playerId: res.playerId,
        sessionId: res.sessionId,
        gameState: res.state,
        eventLog: [],
        errorToast: null,
      });
    } catch {
      showErrorToast(set, 'Không kết nối được máy chủ. Thử lại sau giây lát.');
    }
  },

  joinRoom: async (code) => {
    const name = get().playerName.trim() || 'Người chơi';
    try {
      const res = await gameClient.joinRoom(code.trim(), name);
      if (!res.success || !res.roomCode || !res.playerId || !res.sessionId || !res.state) {
        showErrorToast(set, res.error ?? 'Không vào được phòng.');
        return;
      }
      saveSession({ roomCode: res.roomCode, playerId: res.playerId, sessionId: res.sessionId, playerName: name });
      set({
        playerName: name,
        roomCode: res.roomCode,
        playerId: res.playerId,
        sessionId: res.sessionId,
        gameState: res.state,
        eventLog: [],
        errorToast: null,
      });
    } catch {
      showErrorToast(set, 'Không kết nối được máy chủ. Thử lại sau giây lát.');
    }
  },

  leaveLocal: () => {
    void voiceService.leave();
    void gameClient.invoke('LeaveRoom').catch(() => {});
    sessionStorage.removeItem(SS_KEY);
    set({ roomCode: null, playerId: null, sessionId: null, gameState: null, eventLog: [], drawnCard: null });
  },

  action: async (method, ...args) => {
    try {
      await gameClient.invoke(method, ...args);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      showErrorToast(
        set,
        msg.includes('Method does not exist')
          ? 'Máy chủ chưa cập nhật bản mới, chức năng này chưa dùng được.'
          : 'Mất kết nối tới server.'
      );
    }
  },

  selectCharacter: async (characterId) => {
    await get().action('SelectCharacter', characterId);
  },

  respondCharacterSwap: async (accept) => {
    const req = get().characterSwapRequest;
    set({ characterSwapRequest: null });
    if (req) await get().action('RespondCharacterSwap', req.fromPlayerId, accept);
  },

  updateSettings: async (rules) => {
    try {
      await gameClient.updateSettings(rules);
    } catch {
      showErrorToast(set, 'Không cập nhật được luật.');
    }
  },

  toggleVoiceJoin: async () => {
    const { voiceJoined, playerId } = get();
    if (!playerId) return;
    if (voiceJoined) {
      await voiceService.leave();
    } else {
      await voiceService.join(playerId);
    }
  },

  toggleVoiceMic: async () => {
    await voiceService.toggleMic();
  },

  toggleVoiceDeafen: () => {
    voiceService.toggleDeafen();
  },

  toggleMutePeer: (peerId) => {
    voiceService.toggleMutePeer(peerId);
  },
}));
