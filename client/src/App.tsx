import { Component, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { CardFanModal } from './components/CardFanModal';
import { CHARACTER_PRESETS, getCharacterForPlayer, getCharacterForSlot, TILE_MAP } from './data/boardTiles';
import { BoardScene } from './scene/BoardScene';
import { soundService } from './services/soundService';
import { useGameStore } from './store/useGameStore';
import { formatMoney, type OwnershipDto, type PlayerDto } from './types/game';

const EMOJI_LIST = ['😂', '😡', '👏', '💸', '🔥'];

const CORNER_POSITIONS = [
  'top-1 left-1 lg:top-2.5 lg:left-2.5',
  'top-1 right-1 lg:top-2.5 lg:right-2.5',
  'bottom-1 left-1 lg:bottom-2.5 lg:left-2.5',
  'bottom-1 right-1 lg:bottom-2.5 lg:right-2.5',
];

function calcNetWorth(player: PlayerDto, ownerships: OwnershipDto[]): number {
  let total = player.moneyMillion;
  for (const own of ownerships) {
    if (own.ownerId !== player.id) continue;
    const tile = TILE_MAP[own.tileId];
    if (!tile) continue;
    total += own.mortgaged ? (tile.mortgage ?? 0) : (tile.buyPrice ?? 0);
    if (tile.type === 'City' && own.floors > 1) {
      total += (own.floors - 1) * 1000;
    }
  }
  return total;
}

/**
 * Thanh đếm ngược lượt tách riêng để KHÔNG làm re-render cả App và 3D BoardScene mỗi 400ms!
 */
function TurnProgressBar({
  deadlineUtc,
  totalSeconds,
}: {
  deadlineUtc?: string | null;
  totalSeconds: number;
}) {
  const [pct, setPct] = useState(100);

  useEffect(() => {
    if (!deadlineUtc) {
      setPct(100);
      return;
    }
    const totalMs = (totalSeconds || 45) * 1000;
    const tick = () => {
      const remain = Math.max(0, new Date(deadlineUtc).getTime() - Date.now());
      setPct((remain / totalMs) * 100);
    };
    tick();
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, [deadlineUtc, totalSeconds]);

  return (
    <div className="w-full h-1 bg-slate-800">
      <div
        className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-400"
        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
      />
    </div>
  );
}

/**
 * Bảo vệ khung 3D: nếu trình duyệt/WebGL gặp lỗi tạm thời, không làm trắng màn hình cả HUD.
 */
class SceneErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Lỗi đồ họa 3D' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-center text-white p-6 text-center gap-3"
          style={{ background: 'radial-gradient(ellipse at 50% 42%, #432b85 0%, #241957 52%, #110b2e 100%)' }}
        >
          <div className="text-lg font-black text-amber-300">⚠️ Khung 3D tạm gặp sự cố</div>
          <div className="text-xs text-slate-300 max-w-xs">{this.state.message}</div>
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="bg-amber-400 text-slate-950 font-black px-4 py-2 rounded-xl text-xs cursor-pointer shadow"
          >
            🔄 Tải lại bàn cờ 3D
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Thẻ người chơi 4 góc siêu gọn (phong cách ZingPlay Ảnh 2):
 * Mỏng, nền kính tối sang trọng, hiện cả Tiền mặt + Tổng tài sản + thanh đếm ngược lượt!
 */
function PlayerCornerCard({
  player,
  netWorth,
  slotIndex,
  isMe,
  isActive,
  turnDeadlineUtc,
  turnTimeoutSeconds,
  isSpeaking,
  isPeerInVoice,
  isMutedByMe,
  isRemoteMuted,
  voiceJoined,
  floatingEmoji,
  onToggleMutePeer,
}: {
  player: PlayerDto;
  netWorth: number;
  slotIndex: number;
  isMe: boolean;
  isActive: boolean;
  turnDeadlineUtc?: string | null;
  turnTimeoutSeconds: number;
  isSpeaking: boolean;
  isPeerInVoice: boolean;
  isMutedByMe: boolean;
  isRemoteMuted: boolean;
  voiceJoined: boolean;
  floatingEmoji?: string;
  onToggleMutePeer: () => void;
}) {
  const preset = getCharacterForPlayer(player, slotIndex);
  const avatarRight = slotIndex === 1 || slotIndex === 3;

  return (
    <div
      className={`pointer-events-auto fixed ${CORNER_POSITIONS[slotIndex % 4]} z-20 flex items-center gap-1 transition-all ${
        avatarRight ? 'flex-row-reverse' : 'flex-row'
      } ${player.isBankrupt ? 'opacity-40 grayscale' : ''}`}
    >
      {/* Avatar vuông gọn */}
      <div
        className={`relative w-9 h-9 lg:w-12 lg:h-12 rounded-lg bg-slate-900/90 p-0.5 shadow-lg border-2 shrink-0 overflow-hidden transition ${
          isSpeaking
            ? 'ring-3 ring-emerald-400 scale-105'
            : isActive
              ? 'ring-2 ring-amber-300 scale-105'
              : ''
        }`}
        style={{ borderColor: preset.color }}
      >
        <img src={preset.image} alt={player.name} className="w-full h-full object-contain" />
        {player.inJail && (
          <span className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-sm">🔒</span>
        )}
        {isSpeaking && (
          <span className="absolute bottom-0 right-0 bg-emerald-500 text-white text-[8px] rounded-tl px-0.5">
            🎙️
          </span>
        )}
      </div>

      {/* Thanh thông tin mảnh gọn kiểu ZingPlay */}
      <div
        className="w-[6.75rem] lg:w-36 rounded-lg bg-slate-950/80 backdrop-blur-md shadow-lg overflow-hidden border"
        style={{ borderColor: isActive ? '#fbbf24' : `${preset.color}aa` }}
      >
        {/* Dòng tên */}
        <div
          className="px-1.5 py-px text-white text-[10px] lg:text-[12px] font-black flex items-center justify-between gap-1 leading-tight"
          style={{ backgroundColor: preset.color }}
        >
          <span className="truncate">
            {player.name}
            {isMe ? ' ★' : ''}
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            {!player.isConnected && !player.isBankrupt && (
              <span className="text-[8px] bg-black/45 px-1 rounded whitespace-nowrap" title="Mất kết nối – máy đang chơi thay">🤖 tự chơi</span>
            )}
            {!isSpeaking && isRemoteMuted && isPeerInVoice && <span className="text-[9px]">🔇</span>}
            {voiceJoined && !isMe && isPeerInVoice && (
              <button
                onClick={onToggleMutePeer}
                title={isMutedByMe ? 'Bật tiếng người này' : 'Tắt tiếng người này'}
                className="bg-black/25 hover:bg-black/45 rounded px-1 text-[9px] cursor-pointer"
              >
                {isMutedByMe ? '🔇' : '🔊'}
              </button>
            )}
          </div>
        </div>

        {/* Tiền mặt & Tổng tài sản */}
        <div className="px-1.5 py-px text-[11px] lg:text-[13px] font-black leading-tight">
          <div className="flex items-center justify-between">
            <span className="text-slate-400 text-[8px] lg:text-[10px] font-bold">Tiền mặt</span>
            <span className="text-amber-300 font-black">{formatMoney(player.moneyMillion)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 text-[8px] lg:text-[10px] font-bold">Tài sản</span>
            <span className="text-sky-200 font-black text-[10px] lg:text-[12px]">{formatMoney(netWorth)}</span>
          </div>
        </div>

        {/* Thanh đếm ngược lượt siêu mỏng (tách component riêng để không re-render 3D) */}
        {isActive && (
          <TurnProgressBar deadlineUtc={turnDeadlineUtc} totalSeconds={turnTimeoutSeconds} />
        )}
      </div>

      {/* Emoji nổi */}
      {floatingEmoji && (
        <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-2xl animate-bounce drop-shadow-lg">
          {floatingEmoji}
        </span>
      )}
    </div>
  );
}

export default function App() {
  const {
    connected,
    playerName,
    playerId,
    gameState,
    eventLog,
    errorToast,
    emojis,
    drawnCard,
    soundEnabled,
    bgmEnabled,
    bgmVolume,
    voiceAnnouncerEnabled,
    autoFollowCamera,
    rollSeq,
    movePath,
    moneyTransfers,
    voiceJoined,
    voiceMicMuted,
    voiceDeafened,
    voicePeers,
    voiceConnectedPeers,
    voiceMutedByMe,
    remoteMutedMap,
    speakingMap,
    setPlayerName,
    dismissCard,
    toggleSound,
    toggleBgm,
    setBgmVolume,
    toggleVoiceAnnouncer,
    toggleAutoFollowCamera,
    initListeners,
    tryAutoReconnect,
    createRoom,
    joinRoom,
    leaveLocal,
    action,
    updateSettings,
    toggleVoiceJoin,
    toggleVoiceMic,
    toggleVoiceDeafen,
    toggleMutePeer,
    characterSwapRequest,
    selectCharacter,
    respondCharacterSwap,
  } = useGameStore();
  /** Mình vừa gửi lời xin đổi nhân vật tới ai (để hiện "đang chờ trả lời") */
  const [swapWaitingFor, setSwapWaitingFor] = useState<{ ownerId: string; charId: string } | null>(null);

  const [joinCode, setJoinCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room') ?? '';
  });
  const [copied, setCopied] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showAssets, setShowAssets] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showEmojiTray, setShowEmojiTray] = useState(false);
  const [showExitMenu, setShowExitMenu] = useState(false);
  const [inspectedTileId, setInspectedTileId] = useState<number | null>(null);
  const [resetCamCount, setResetCamCount] = useState(0);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [showIosTip, setShowIosTip] = useState(() => {
    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    return isIos && !isStandalone;
  });

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  useEffect(() => {
    initListeners();
    void tryAutoReconnect();

    // Trên màn hình cảm ứng, 'pointerdown' KHÔNG được tính là cú chạm mở khóa âm thanh,
    // nên nghe cả touchend / click / keydown; gỡ khi đã mở khóa xong.
    const evs = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    const unlock = () => {
      if (soundService.unlockAndStartBgm()) evs.forEach((ev) => window.removeEventListener(ev, unlock));
    };
    evs.forEach((ev) => window.addEventListener(ev, unlock));
    return () => evs.forEach((ev) => window.removeEventListener(ev, unlock));
  }, [initListeners, tryAutoReconnect]);

  // Nhạc nền chỉ phát khi ván đã bắt đầu (màn hình chính & phòng chờ thì im)
  const inGame = !!gameState && gameState.phase !== 'Lobby';
  useEffect(() => {
    soundService.setInGame(inGame);
  }, [inGame]);

  // Toast sự kiện mảnh tự ẩn sau 2.8 giây (không chắn giữa trên mãi)
  const latestEventMsg = eventLog[0]?.message;
  useEffect(() => {
    if (!latestEventMsg) return;
    setBannerVisible(true);
    const t = window.setTimeout(() => setBannerVisible(false), 2800);
    return () => window.clearTimeout(t);
  }, [latestEventMsg]);

  const netWorthByPlayer = useMemo(() => {
    if (!gameState) return {};
    return Object.fromEntries(gameState.players.map((p) => [p.id, calcNetWorth(p, gameState.ownerships)]));
  }, [gameState]);

  const handleSelectTile3D = useCallback(
    (tileId: number) => {
      const st = useGameStore.getState().gameState;
      const myId = useGameStore.getState().playerId;
      const mePlayer = st?.players.find((p) => p.id === myId);
      if (st && st.currentPlayerId === myId && st.phase === 'WaitBus' && mePlayer && tileId !== mePlayer.position) {
        void action('BusTravel', tileId);
        return;
      }
      setInspectedTileId(tileId);
    },
    [action]
  );

  // 1. SẢNH CHỜ (Nền Đêm Lễ Hội sang trọng)
  if (!gameState) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-4"
        style={{ background: 'radial-gradient(ellipse at 50% 35%, #432b85 0%, #241957 55%, #110b2e 100%)' }}
      >
        <div className="w-full max-w-md bg-white/95 backdrop-blur rounded-3xl shadow-2xl border-2 border-amber-300/60 p-5 space-y-4">
          <div className="text-center">
            <div className="inline-block bg-red-600 text-yellow-300 font-black text-[11px] px-3 py-0.5 rounded-full tracking-wider shadow-sm mb-1.5">
              🇻🇳 VÌ MỘT VIỆT NAM THỊNH VƯỢNG · 32 Ô
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-indigo-950 tracking-tight">CỜ TỶ PHÚ 3D</h1>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">Bàn cờ 3D Việt Nam · Voice Chat 4 người</p>

            <div className="flex justify-center gap-2 mt-3">
              {[0, 1, 2, 3].map((idx) => {
                const c = getCharacterForSlot(idx);
                return (
                  <div
                    key={c.id}
                    className="w-13 h-13 rounded-2xl bg-indigo-50 border-2 p-1 shadow-sm"
                    style={{ borderColor: c.color }}
                  >
                    <img src={c.image} alt={c.name} className="w-full h-full object-contain" />
                  </div>
                );
              })}
            </div>
          </div>

          {showIosTip && (
            <div className="bg-sky-50 border border-sky-200 text-sky-900 text-xs px-3 py-2 rounded-xl flex items-start justify-between gap-2">
              <span>
                📱 <b>Chơi Full màn hình iPhone:</b> Bấm <b>Chia sẻ</b> → <b>Thêm vào Màn hình chính</b>!
              </span>
              <button onClick={() => setShowIosTip(false)} className="font-black text-sky-500 cursor-pointer">✕</button>
            </div>
          )}

          {errorToast && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2 rounded-xl font-medium">
              {errorToast}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Tên của bạn</label>
            <input
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Ví dụ: Nam, Lan, Minh..."
              className="w-full border-2 border-indigo-200 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 outline-none font-bold text-slate-800 text-sm"
            />
          </div>

          <button
            onClick={() => void createRoom()}
            className="w-full bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 active:scale-[0.98] text-slate-950 font-black py-3 rounded-xl shadow-lg cursor-pointer transition text-sm"
          >
            🎲 TẠO PHÒNG MỚI (MAX 4 NGƯỜI)
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 text-[10px] text-slate-400 font-bold">HOẶC VÀO PHÒNG BẠN BÈ</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <div className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Mã 4 số"
              maxLength={6}
              className="flex-1 border-2 border-indigo-200 focus:border-indigo-500 rounded-xl px-3 py-2.5 outline-none text-center font-black tracking-widest text-base text-slate-800"
            />
            <button
              onClick={() => void joinRoom(joinCode)}
              disabled={!joinCode.trim()}
              className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-black px-5 rounded-xl cursor-pointer shadow text-sm"
            >
              VÀO
            </button>
          </div>
        </div>
      </div>
    );
  }

  const me = gameState.players.find((p) => p.id === playerId);
  const isHost = gameState.hostPlayerId === playerId;
  // Đang tung chọn người đi trước thì chưa phải lượt của ai
  const isMyTurn = gameState.phase !== 'OrderRoll' && gameState.currentPlayerId === playerId;
  const currentTile = me ? TILE_MAP[me.position] : undefined;
  const ownershipByTile = Object.fromEntries(gameState.ownerships.map((o) => [o.tileId, o]));
  const playerById = Object.fromEntries(gameState.players.map((p) => [p.id, p]));

  // 2. PHÒNG CHỜ (LOBBY)
  if (gameState.phase === 'Lobby') {
    const shareUrl = `${window.location.origin}?room=${gameState.roomCode}`;
    const notReadyCount = gameState.players.filter(
      (p) => p.id !== gameState.hostPlayerId && (!p.isReady || !p.isConnected)
    ).length;
    const canStart = gameState.players.length >= 2 && notReadyCount === 0;
    const copyLink = () => {
      void navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    };

    return (
      <div
        className="min-h-screen p-3 flex items-center justify-center"
        style={{ background: 'radial-gradient(ellipse at 50% 35%, #432b85 0%, #241957 55%, #110b2e 100%)' }}
      >
        <div className="w-full max-w-lg bg-white/95 rounded-3xl p-5 shadow-2xl border-2 border-amber-300/60 space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-slate-400">MÃ PHÒNG</p>
              <p className="text-3xl font-black tracking-widest text-indigo-700">{gameState.roomCode}</p>
            </div>
            <button
              onClick={copyLink}
              className="bg-indigo-100 hover:bg-indigo-200 text-indigo-900 px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer"
            >
              {copied ? '✓ Đã copy!' : '🔗 Copy link mời'}
            </button>
          </div>

          {errorToast && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2 rounded-xl">{errorToast}</div>
          )}

          {/* CHỌN NHÂN VẬT: trống -> lấy luôn; của người khác -> xin đổi */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Chọn nhân vật</p>
            <div className="grid grid-cols-4 gap-2">
              {CHARACTER_PRESETS.map((c) => {
                const ownerIdx = gameState.players.findIndex((p, i) => getCharacterForPlayer(p, i).id === c.id);
                const owner = ownerIdx >= 0 ? gameState.players[ownerIdx] : undefined;
                const isMine = owner?.id === playerId;
                const waiting = !!owner && swapWaitingFor?.ownerId === owner.id && swapWaitingFor.charId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      if (isMine) return;
                      if (!owner) {
                        void selectCharacter(c.id);
                        return;
                      }
                      if (
                        window.confirm(
                          `"${c.name}" đang là nhân vật của ${owner.name}.\nGửi lời đề nghị đổi nhân vật với ${owner.name}?`
                        )
                      ) {
                        void selectCharacter(c.id);
                        setSwapWaitingFor({ ownerId: owner.id, charId: c.id });
                        window.setTimeout(() => setSwapWaitingFor(null), 12000);
                      }
                    }}
                    className={`relative rounded-2xl p-1 pb-1.5 border-[3px] transition cursor-pointer text-center ${
                      isMine ? 'scale-[1.04] shadow-lg' : 'hover:scale-[1.03] opacity-95'
                    }`}
                    style={{
                      borderColor: c.color,
                      background: isMine ? `${c.color}26` : '#f8fafc',
                    }}
                  >
                    <img src={c.image} alt={c.name} className="w-full aspect-square object-cover rounded-xl" />
                    <div className="text-[10px] sm:text-[11px] font-black mt-1 leading-tight" style={{ color: c.borderHex }}>
                      {c.name}
                    </div>
                    <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 truncate leading-tight">
                      {isMine ? '✓ Của bạn' : owner ? (waiting ? '⏳ Chờ trả lời…' : `👤 ${owner.name}`) : 'Còn trống'}
                    </div>
                    {isMine && (
                      <span
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full text-white text-xs font-black flex items-center justify-center shadow"
                        style={{ background: c.color }}
                      >
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Có người xin đổi nhân vật với mình */}
          {characterSwapRequest && (() => {
            const give = CHARACTER_PRESETS.find((c) => c.id === characterSwapRequest.toCharacter);
            const receive = CHARACTER_PRESETS.find((c) => c.id === characterSwapRequest.fromCharacter);
            return (
              <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
                <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border-2 border-amber-300 space-y-3 text-center">
                  <p className="font-black text-indigo-950 text-base">🔄 Đề nghị đổi nhân vật</p>
                  <p className="text-sm text-slate-600">
                    <b>{characterSwapRequest.fromName}</b> muốn đổi nhân vật với bạn
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    {[
                      { label: 'Bạn đưa', c: give },
                      { label: 'Bạn nhận', c: receive },
                    ].map(({ label, c }, i) => (
                      <div key={label} className="flex items-center gap-3">
                        {i === 1 && <span className="text-2xl">⇄</span>}
                        <div className="w-24">
                          <div className="text-[10px] font-bold text-slate-400 uppercase mb-1">{label}</div>
                          {c && (
                            <>
                              <img
                                src={c.image}
                                alt={c.name}
                                className="w-24 h-24 rounded-2xl border-[3px] object-cover"
                                style={{ borderColor: c.color }}
                              />
                              <div className="text-[11px] font-black mt-1" style={{ color: c.borderHex }}>
                                {c.name}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => void respondCharacterSwap(false)}
                      className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-black py-2.5 rounded-xl cursor-pointer text-sm"
                    >
                      Từ chối
                    </button>
                    <button
                      onClick={() => void respondCharacterSwap(true)}
                      className="flex-1 bg-gradient-to-b from-emerald-400 to-emerald-600 text-white font-black py-2.5 rounded-xl cursor-pointer text-sm shadow"
                    >
                      Đồng ý đổi
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-slate-400 uppercase">Người chơi ({gameState.players.length}/4)</p>
            {gameState.players.map((p, idx) => {
              const preset = getCharacterForPlayer(p, idx);
              const isSpeaking = Boolean(speakingMap[p.id]);
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl px-3 py-1.5 border-2 transition ${
                    isSpeaking ? 'bg-emerald-50 border-emerald-400' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-white border-2 p-0.5 shrink-0" style={{ borderColor: preset.color }}>
                      <img src={preset.image} alt={preset.name} className="w-full h-full object-contain" />
                    </div>
                    <div>
                      <div className="font-black text-slate-800 text-xs sm:text-sm">
                        {p.name} {p.id === playerId ? '(Bạn)' : ''}
                        {p.id === gameState.hostPlayerId ? ' 👑' : ''}
                        {isSpeaking ? ' 🎙️' : ''}
                      </div>
                      <div className="text-[10px] font-semibold" style={{ color: preset.color }}>
                        {preset.name}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        !p.isConnected
                          ? 'bg-red-100 text-red-700'
                          : p.isReady || p.id === gameState.hostPlayerId
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {!p.isConnected
                        ? 'Mất mạng…'
                        : p.id === gameState.hostPlayerId
                          ? 'Chủ phòng'
                          : p.isReady
                            ? '✓ Sẵn sàng'
                            : 'Chưa sẵn sàng'}
                    </span>
                    {isHost && p.id !== playerId && (
                      <button
                        onClick={() => {
                          if (window.confirm(`Mời ${p.name} ra khỏi phòng?`)) void action('KickPlayer', p.id);
                        }}
                        title="Mời ra khỏi phòng"
                        className="w-7 h-7 rounded-full bg-red-100 hover:bg-red-200 text-red-600 font-black text-xs cursor-pointer flex items-center justify-center"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
            <div className="text-xs">
              <div className="font-black text-emerald-800">🎙️ Voice Chat 4 người</div>
              <div className="text-emerald-700/80 text-[11px]">
                {voiceJoined
                  ? voiceConnectedPeers.length > 0
                    ? `🟢 Đã thông tiếng với ${voiceConnectedPeers.length} người bạn`
                    : voicePeers.length > 0
                      ? `🟡 Đang nối mạng âm thanh (${voicePeers.length} người)...`
                      : '🟢 Mic đã sẵn sàng (chờ bạn bè bấm Bật Voice)'
                  : 'Bấm bật để nói chuyện & thử mic'}
              </div>
            </div>
            <div className="flex gap-1.5 shrink-0">
              {voiceJoined && (
                <button
                  onClick={() => void toggleVoiceMic()}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                    voiceMicMuted ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'
                  }`}
                >
                  {voiceMicMuted ? '🔇 Tắt' : '🎤 Bật'}
                </button>
              )}
              <button
                onClick={() => void toggleVoiceJoin()}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                  voiceJoined ? 'bg-slate-200 text-slate-800' : 'bg-emerald-600 text-white'
                }`}
              >
                {voiceJoined ? 'Rời' : 'Bật Voice'}
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs text-slate-700">
            <p className="font-black text-slate-400 text-[10px] uppercase">Luật nhóm (Chủ phòng chỉnh)</p>
            <label className="flex items-center justify-between font-semibold">
              <span>Trộn 8 thẻ Troll vui nhộn</span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={gameState.rules.enableTrollCards}
                onChange={(e) => void updateSettings({ ...gameState.rules, enableTrollCards: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
            <label className="flex items-center justify-between font-semibold">
              <span>Dừng đúng XUẤT PHÁT nhận 4 Tỷ</span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={gameState.rules.doubleOnExactStart}
                onChange={(e) => void updateSettings({ ...gameState.rules, doubleOnExactStart: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
            </label>
          </div>

          <div className="flex gap-2">
            {!isHost && me && (
              <button
                onClick={() => void action('UpdateLobby', me.token, me.color, !me.isReady)}
                className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white font-black py-2.5 rounded-xl cursor-pointer shadow text-sm"
              >
                {me.isReady ? 'HỦY SẴN SÀNG' : 'SẴN SÀNG'}
              </button>
            )}
            {isHost && (
              <button
                onClick={() => void action('StartGame')}
                disabled={!canStart}
                className="flex-1 bg-gradient-to-b from-amber-400 to-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black py-2.5 rounded-xl cursor-pointer shadow text-sm"
              >
                {gameState.players.length < 2
                  ? '⏳ CHỜ THÊM NGƯỜI CHƠI'
                  : notReadyCount > 0
                    ? `⏳ CHỜ ${notReadyCount} NGƯỜI SẴN SÀNG`
                    : `🚀 BẮT ĐẦU (${gameState.players.length} NGƯỜI)`}
              </button>
            )}
            <button onClick={leaveLocal} className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-3.5 rounded-xl text-xs font-black cursor-pointer">
              Thoát
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. MÀN HÌNH CHƠI 3D MOBILE-FIRST KIỂU ZINGPLAY (Ảnh 2)
  const myOwnedTiles = gameState.ownerships.filter((o) => o.ownerId === playerId);
  const currentPlayer = gameState.players[gameState.currentPlayerIndex];
  const inspectedTile = inspectedTileId ? TILE_MAP[inspectedTileId] : null;
  const inspectedOwn = inspectedTileId ? ownershipByTile[inspectedTileId] : undefined;

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none">
      {/* Bàn cờ 3D Đêm Lễ Hội + Camera sát + Tự động bám nhân vật + Hiệu ứng tiền bay */}
      <SceneErrorBoundary>
        <BoardScene
          gameState={gameState}
          myPlayerId={playerId}
          resetCameraCount={resetCamCount}
          autoFollowCamera={autoFollowCamera}
          rollSeq={rollSeq}
          movePath={movePath}
          moneyTransfers={moneyTransfers}
          onSelectTile={handleSelectTile3D}
        />
      </SceneErrorBoundary>

      {/* 4 THẺ NGƯỜI CHƠI MỎNG GỌN Ở 4 GÓC */}
      {gameState.players.map((p, idx) => (
        <PlayerCornerCard
          key={p.id}
          player={p}
          netWorth={netWorthByPlayer[p.id] ?? p.moneyMillion}
          slotIndex={idx}
          isMe={p.id === playerId}
          isActive={gameState.phase !== 'OrderRoll' && p.id === gameState.currentPlayerId}
          turnDeadlineUtc={gameState.turnDeadlineUtc}
          turnTimeoutSeconds={gameState.rules.turnTimeoutSeconds || 45}
          isSpeaking={Boolean(speakingMap[p.id])}
          isPeerInVoice={voicePeers.includes(p.id)}
          isMutedByMe={Boolean(voiceMutedByMe[p.id])}
          isRemoteMuted={Boolean(remoteMutedMap[p.id])}
          voiceJoined={voiceJoined}
          floatingEmoji={emojis.find((e) => e.playerId === p.id)?.emoji}
          onToggleMutePeer={() => toggleMutePeer(p.id)}
        />
      ))}

      {/* TOAST SỰ KIỆN MẢNH TỰ ẨN (không chắn lâu trên màn hình điện thoại) */}
      <div className="pointer-events-none fixed top-2 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 max-w-[44vw]">
        {bannerVisible && latestEventMsg && (
          <div className="bg-slate-950/80 backdrop-blur border border-amber-400/40 px-3 py-0.5 rounded-full shadow text-[10px] sm:text-xs font-bold text-amber-200 truncate max-w-full">
            {latestEventMsg}
          </div>
        )}
        {!connected && (
          <div className="bg-red-600/90 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow">
            Đang kết nối lại...
          </div>
        )}
        {errorToast && (
          <div className="bg-red-600/95 text-white text-[11px] font-bold px-3 py-0.5 rounded-full shadow-lg">
            {errorToast}
          </div>
        )}
      </div>

      {/* CỘT PHẢI SIÊU GỌN CHỈ 2 NÚT (Emoji + Menu ⚙️) → HẾT 100% LỖI ĐÈ AVATAR! */}
      <div className="fixed right-2 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
        {/* Nút Emoji */}
        <div className="relative">
          <button
            onClick={() => {
              setShowEmojiTray((v) => !v);
              setShowMenu(false);
            }}
            title="Emoji cảm xúc"
            className="w-10 h-10 lg:w-12 lg:h-12 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg border-2 border-white flex items-center justify-center text-base cursor-pointer transition active:scale-90"
          >
            😊
          </button>
          {showEmojiTray && (
            <div className="absolute right-13 top-1/2 -translate-y-1/2 bg-slate-900/95 rounded-full px-2 py-1 shadow-xl border border-amber-400/50 flex gap-1">
              {EMOJI_LIST.map((em) => (
                <button
                  key={em}
                  onClick={() => {
                    void action('SendEmoji', em);
                    setShowEmojiTray(false);
                  }}
                  className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-base cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Nút Menu tổng hợp ⚙️ (gom Đất, Nhật ký, Camera, Nhạc, Fullscreen, Thoát) */}
        <button
          onClick={() => {
            setShowMenu((v) => !v);
            setShowEmojiTray(false);
          }}
          title="Menu & Cài đặt"
          className="relative w-10 h-10 lg:w-12 lg:h-12 rounded-full bg-slate-900/90 hover:bg-slate-800 text-white shadow-lg border-2 border-amber-300/70 flex items-center justify-center text-base cursor-pointer transition active:scale-90"
        >
          ⚙️
        </button>
        {/* Đất của tôi */}
        <button
          onClick={() => { setShowAssets(true); setShowMenu(false); setShowEmojiTray(false); }}
          title="Đất của tôi"
          className="relative w-10 h-10 lg:w-12 lg:h-12 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white shadow-lg border-2 border-white flex items-center justify-center text-lg cursor-pointer transition active:scale-90"
        >
          🏠
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-black rounded-full min-w-4 h-4 px-0.5 flex items-center justify-center border border-white">
            {myOwnedTiles.length}
          </span>
        </button>
        {/* Toàn màn hình */}
        <button
          onClick={() => toggleFullscreen()}
          title="Toàn màn hình"
          className="w-10 h-10 lg:w-12 lg:h-12 rounded-full bg-sky-500 hover:bg-sky-400 text-white shadow-lg border-2 border-white flex items-center justify-center cursor-pointer transition active:scale-90"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
      </div>

      {/* Bấm ra ngoài thì tự đóng menu ⚙️ */}
      {showMenu && <div className="fixed inset-0 z-[25]" onClick={() => setShowMenu(false)} />}
      {/* Bấm ra ngoài thì tự đóng khay emoji (các nút bên phải z-20 vẫn bấm được) */}
      {showEmojiTray && <div className="fixed inset-0 z-[15]" onClick={() => setShowEmojiTray(false)} />}

      {/* BẢNG MENU TỔNG HỢP GỌN GÀNG KHI BẤM ⚙️ */}
      {showMenu && (
        <div
          className="fixed right-13 top-1/2 -translate-y-1/2 z-30 w-52 bg-slate-900/95 backdrop-blur-md border border-amber-400/40 rounded-2xl p-2 shadow-2xl text-xs text-white space-y-1"
        >
          <button
            onClick={() => { setShowLog(true); setShowMenu(false); }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/10 cursor-pointer font-bold"
          >
            <span>📜 Nhật ký ván</span>
          </button>
          <button
            onClick={toggleAutoFollowCamera}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/10 cursor-pointer font-bold"
          >
            <span>🎥 Camera bám quân</span>
            <span className={autoFollowCamera ? 'text-emerald-400' : 'text-slate-400'}>{autoFollowCamera ? 'BẬT' : 'TẮT'}</span>
          </button>
          <button
            onClick={() => { setResetCamCount((c) => c + 1); setShowMenu(false); }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/10 cursor-pointer font-bold"
          >
            <span>🎯 Đặt lại góc nhìn</span>
          </button>
          <div className="border-t border-white/10 my-1" />
          <button
            onClick={toggleBgm}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/10 cursor-pointer font-bold"
          >
            <span>🎵 Nhạc nền</span>
            <span className={bgmEnabled ? 'text-emerald-400' : 'text-slate-400'}>{bgmEnabled ? 'BẬT' : 'TẮT'}</span>
          </button>
          <div className="flex items-center gap-2 px-2.5 py-1">
            <span className="text-sm" aria-hidden>{bgmVolume === 0 ? '🔈' : bgmVolume < 0.5 ? '🔉' : '🔊'}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(bgmVolume * 100)}
              onChange={(e) => setBgmVolume(Number(e.target.value) / 100)}
              aria-label="Độ to nhạc nền"
              className="flex-1 h-5 cursor-pointer accent-amber-400"
            />
            <span className="w-8 text-right text-[11px] font-black text-amber-300 tabular-nums">{Math.round(bgmVolume * 100)}%</span>
          </div>
          <button
            onClick={toggleSound}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/10 cursor-pointer font-bold"
          >
            <span>🔔 Hiệu ứng & nhạc meme</span>
            <span className={soundEnabled ? 'text-emerald-400' : 'text-slate-400'}>{soundEnabled ? 'BẬT' : 'TẮT'}</span>
          </button>
          <button
            onClick={toggleVoiceAnnouncer}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-white/10 cursor-pointer font-bold"
          >
            <span>🗣️ Giọng đọc</span>
            <span className={voiceAnnouncerEnabled ? 'text-emerald-400' : 'text-slate-400'}>
              {voiceAnnouncerEnabled ? 'BẬT' : 'TẮT'}
            </span>
          </button>
          <div className="border-t border-white/10 my-1" />
          <button
            onClick={() => { setShowExitMenu(true); setShowMenu(false); }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/35 text-red-300 cursor-pointer font-bold"
          >
            <span>🚪 Thoát / Chơi lại</span>
          </button>
        </div>
      )}

      {/* HIỆU ỨNG XÒE THẺ BÀI CƠ HỘI / KHÍ VẬN → CHỌN → THU GỌN & LẬT 3D */}
      <CardFanModal
        pendingPick={gameState.phase === 'WaitCardPick' ? gameState.pendingCardPick : null}
        drawnCard={drawnCard}
        pickerName={currentPlayer?.name ?? 'Người chơi'}
        isMyTurn={isMyTurn}
        onPickCard={(idx) => void action('PickCard', idx)}
        onDismiss={dismissCard}
      />

      {/* POPUP THOÁT PHÒNG / CHƠI LẠI */}
      {showExitMenu && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowExitMenu(false)}>
          <div className="w-full max-w-xs bg-white text-slate-900 rounded-2xl p-4 shadow-2xl space-y-2.5 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-black text-slate-900">Tùy chọn ván chơi</h3>
            {isHost && (
              <button
                onClick={() => { setShowExitMenu(false); void action('PlayAgain'); }}
                className="w-full bg-amber-400 hover:bg-amber-500 text-slate-950 font-black py-2 rounded-xl text-xs cursor-pointer shadow"
              >
                🔄 Chơi lại từ đầu (Về Phòng chờ)
              </button>
            )}
            <button
              onClick={() => { setShowExitMenu(false); leaveLocal(); }}
              className="w-full bg-red-500 hover:bg-red-600 text-white font-black py-2 rounded-xl text-xs cursor-pointer shadow"
            >
              🚪 Rời phòng về Sảnh chính
            </button>
            <button onClick={() => setShowExitMenu(false)} className="w-full bg-slate-100 text-slate-700 font-bold py-2 rounded-xl text-xs cursor-pointer">
              Tiếp tục chơi
            </button>
          </div>
        </div>
      )}

      {/* POPUP XEM THÔNG TIN Ô ĐẤT CÓ ẢNH BIỂU TƯỢNG ĐỊA DANH SẮC NÉT */}
      {inspectedTile && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/45 p-2 sm:p-4" onClick={() => setInspectedTileId(null)}>
          <div className="w-full max-w-xs landscape:max-w-lg max-h-[calc(100dvh-1rem)] flex flex-col bg-white text-slate-900 rounded-2xl overflow-hidden shadow-2xl border-2 border-white" onClick={(e) => e.stopPropagation()}>
            <div className="shrink-0 px-3.5 py-2 text-white font-black text-sm flex items-center justify-between" style={{ backgroundColor: inspectedTile.color }}>
              <span>Ô {inspectedTile.id.toString().padStart(2, '0')} · {inspectedTile.name}</span>
              <button onClick={() => setInspectedTileId(null)} className="text-white/80 hover:text-white cursor-pointer text-base px-1">✕</button>
            </div>

            <div className="flex flex-col landscape:flex-row min-h-0 overflow-y-auto">

            {inspectedTile.landmarkImage && (
              <div className="shrink-0 bg-indigo-50 py-2 px-4 flex flex-col items-center justify-center border-b landscape:border-b-0 landscape:border-r border-slate-100 landscape:w-44">
                <img src={inspectedTile.landmarkImage} alt={inspectedTile.name} className="w-20 h-20 landscape:w-24 landscape:h-24 object-contain drop-shadow" />
                {inspectedTile.landmarkLabel && (
                  <span className="text-[11px] font-bold text-indigo-800 mt-0.5">{inspectedTile.landmarkLabel}</span>
                )}
              </div>
            )}

            <div className="flex-1 p-3 space-y-1 text-xs">
              {inspectedTile.buyPrice ? (
                <>
                  <div className="flex justify-between"><span>Mua đất (tầng 1):</span><b className="text-emerald-700">{formatMoney(inspectedTile.buyPrice)}</b></div>
                  {inspectedTile.type === 'City' && <div className="flex justify-between"><span>Xây thêm 1 tầng:</span><b>1 Tỷ</b></div>}
                  <div className="flex justify-between"><span>Cầm cố:</span><b>{formatMoney(inspectedTile.mortgage ?? 0)}</b></div>
                  {inspectedTile.fees && (
                    <div className="bg-slate-100 rounded-xl p-2 mt-1.5 space-y-0.5">
                      <div className="font-bold text-slate-600 text-[11px]">Phí tham quan:</div>
                      {inspectedTile.fees.map((f, i) => (
                        <div key={i} className="flex justify-between">
                          <span>{inspectedTile.type === 'City' ? `Tầng ${i + 1}` : `Sở hữu ${i + 1} khu`}</span>
                          <b className="text-indigo-700">{formatMoney(f)}</b>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="pt-1 border-t border-slate-200 flex justify-between">
                    <span>Chủ sở hữu:</span>
                    <b>{inspectedOwn ? `${playerById[inspectedOwn.ownerId]?.name} (Tầng ${inspectedOwn.floors})` : 'Chưa có chủ'}</b>
                  </div>
                </>
              ) : (
                <p className="text-slate-600 text-center">Ô chức năng đặc biệt trên bàn cờ 32 ô.</p>
              )}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* NGĂN KÉO TÀI SẢN CÓ THUMBNAIL BIỂU TƯỢNG ĐỊA DANH */}
      {showAssets && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowAssets(false)}>
          <div className="w-full max-w-xs max-h-[calc(100dvh-1rem)] overflow-y-auto bg-white rounded-2xl p-3.5 space-y-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase text-indigo-900">Đất của bạn ({myOwnedTiles.length})</h2>
              <button onClick={() => setShowAssets(false)} className="text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer">Đóng ✕</button>
            </div>
            {myOwnedTiles.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">Chưa sở hữu tỉnh thành nào.</p>
            ) : (
              myOwnedTiles.map((own) => {
                const t = TILE_MAP[own.tileId];
                return (
                  <div key={own.tileId} className="bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {t.landmarkImage && (
                        <img src={t.landmarkImage} alt={t.name} className="w-8 h-8 object-contain shrink-0 bg-white rounded-lg p-0.5 border border-slate-200" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                          {t.name}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {own.mortgaged ? 'Đang cầm cố' : t.type === 'City' ? `Tầng ${own.floors}/4` : 'Khu nghỉ dưỡng'}
                        </div>
                      </div>
                    </div>
                    {isMyTurn && (gameState.phase === 'PostAction' || gameState.phase === 'PayDebt') && (
                      <div className="flex gap-1 shrink-0">
                        {own.floors > 1 && !own.mortgaged && (
                          <button onClick={() => void action('SellFloor', own.tileId)} className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold cursor-pointer">-Tầng</button>
                        )}
                        {!own.mortgaged && own.floors === 1 && (
                          <button onClick={() => void action('Mortgage', own.tileId)} className="bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-bold cursor-pointer">Cầm cố</button>
                        )}
                        {own.mortgaged && gameState.phase === 'PostAction' && (
                          <button onClick={() => void action('Unmortgage', own.tileId)} className="bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-bold cursor-pointer">Chuộc</button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* NGĂN KÉO NHẬT KÝ SỰ KIỆN */}
      {showLog && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowLog(false)}>
          <div className="w-full max-w-xs max-h-[65vh] overflow-y-auto bg-white rounded-2xl p-3.5 space-y-1.5 shadow-2xl text-xs text-slate-700" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-black uppercase text-indigo-900">Nhật ký ván chơi</h2>
              <button onClick={() => setShowLog(false)} className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer">Đóng ✕</button>
            </div>
            {eventLog.map((ev, i) => (
              <div key={i} className="border-b border-slate-100 pb-1">• {ev.message}</div>
            ))}
          </div>
        </div>
      )}

      {/* ĐẦU VÁN: MỌI NGƯỜI TUNG XÚC XẮC, AI CAO NHẤT ĐI TRƯỚC */}
      {gameState.phase === 'OrderRoll' && (() => {
        const dice = gameState.orderDice ?? {};
        const iRolled = !!playerId && !!dice[playerId];
        const best = Math.max(0, ...Object.values(dice).map((d) => d[0] + d[1]));
        const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
        return (
          <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/45 p-3">
            <div className="w-full max-w-xs max-h-[calc(100dvh-1.5rem)] overflow-y-auto bg-white rounded-2xl p-4 shadow-2xl border-4 border-amber-300 text-center">
              <h2 className="font-black text-indigo-900 text-base leading-tight">🎲 TUNG XÚC XẮC CHỌN NGƯỜI ĐI TRƯỚC</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">Ai cao điểm nhất được đi đầu tiên</p>
              <div className="mt-3 space-y-1.5">
                {gameState.players.map((p, pIdx) => {
                  const d = dice[p.id];
                  const total = d ? d[0] + d[1] : 0;
                  const leading = !!d && total === best;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between rounded-xl px-3 py-1.5 border-2 ${leading ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: getCharacterForPlayer(p, pIdx).color }} />
                        <span className="font-bold text-slate-800 text-sm truncate">
                          {p.name}{p.id === playerId ? ' (Bạn)' : ''}
                        </span>
                      </span>
                      {d ? (
                        <span className="flex items-center gap-1 shrink-0">
                          <span className="text-2xl leading-none text-slate-800">{FACES[d[0] - 1]}{FACES[d[1] - 1]}</span>
                          <span className="font-black text-indigo-700 w-6 text-right">{total}</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-bold shrink-0">{p.isConnected ? 'đang chờ…' : '🤖 máy tung'}</span>
                      )}
                    </div>
                  );
                })}
              </div>
              {!iRolled ? (
                <button
                  onClick={() => void action('RollForOrder')}
                  className="mt-3 w-full bg-gradient-to-b from-orange-400 via-red-500 to-red-700 hover:brightness-110 active:scale-95 text-white font-black py-2.5 rounded-xl shadow-lg border-2 border-amber-200 cursor-pointer text-lg"
                >
                  🎲 ĐỔ
                </button>
              ) : (
                <p className="mt-3 text-xs font-bold text-slate-500">Chờ mọi người tung… (hết giờ máy sẽ tung thay)</p>
              )}
            </div>
          </div>
        );
      })()}

      {/* NÚT ĐỔ TO TRÒN GIỮA BÀN CỜ (kiểu ZingPlay) */}
      {isMyTurn && gameState.phase === 'WaitRoll' && !me?.inJail && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <button
            onClick={() => void action('RollDice')}
            className="pointer-events-auto w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-gradient-to-b from-orange-400 via-red-500 to-red-700 hover:brightness-110 active:scale-90 text-white font-black shadow-2xl shadow-red-700/60 border-4 border-amber-200 ring-4 ring-red-900/40 flex flex-col items-center justify-center leading-none cursor-pointer transition"
          >
            <span className="text-3xl drop-shadow">🎲</span>
            <span className="text-xl sm:text-2xl mt-1 tracking-wider drop-shadow-[0_2px_0_rgba(0,0,0,0.4)]">ĐỔ</span>
          </button>
        </div>
      )}

      {/* CỤM HÀNH ĐỘNG NHỎ GỌN + NÚT MIC TRÒN GỌN (kiểu ZingPlay Ảnh 2!) */}
      <div className="pointer-events-none fixed bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
        {gameState.phase === 'OrderRoll' ? null : gameState.phase === 'GameOver' ? (
          <div className="pointer-events-auto bg-slate-950/90 border-2 border-amber-400 rounded-2xl px-4 py-2 shadow-2xl text-center flex items-center gap-3">
            <span className="text-xs sm:text-sm font-black text-amber-300">
              🏆 {playerById[gameState.winnerPlayerId ?? '']?.name} THẮNG!
            </span>
            {isHost && (
              <button
                onClick={() => void action('PlayAgain')}
                className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black px-3 py-1 rounded-lg text-xs cursor-pointer"
              >
                Ván mới
              </button>
            )}
          </div>
        ) : isMyTurn ? (
          <>

            {gameState.phase === 'WaitRoll' && me?.inJail && (
              <div className="pointer-events-auto bg-slate-950/85 backdrop-blur border border-white/20 rounded-full px-2.5 py-1.5 flex items-center gap-1.5 shadow-xl">
                <button onClick={() => void action('ResolveJail', 'roll')} className="bg-sky-500 text-white font-black py-1.5 px-3.5 rounded-full text-[13px] sm:text-sm cursor-pointer">🎲 Đổ đôi</button>
                <button onClick={() => void action('ResolveJail', 'pay')} className="bg-amber-400 text-slate-950 font-black py-1.5 px-3.5 rounded-full text-[13px] sm:text-sm cursor-pointer">Trả 1 Tỷ</button>
                {me.jailFreeCards > 0 && (
                  <button onClick={() => void action('ResolveJail', 'card')} className="bg-emerald-500 text-white font-black py-1.5 px-3.5 rounded-full text-[13px] sm:text-sm cursor-pointer">Thẻ ({me.jailFreeCards})</button>
                )}
              </div>
            )}

            {gameState.phase === 'WaitBuy' && currentTile && (
              <div className="pointer-events-auto bg-slate-950/85 backdrop-blur border border-amber-400/50 rounded-full px-2.5 py-1.5 flex items-center gap-1.5 shadow-xl">
                {currentTile.landmarkImage && (
                  <img src={currentTile.landmarkImage} alt={currentTile.name} className="w-7 h-7 object-contain rounded-full bg-white p-0.5" />
                )}
                <button
                  onClick={() => void action('BuyProperty')}
                  className="bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black py-2 px-4 rounded-full text-[13px] sm:text-sm cursor-pointer shadow"
                >
                  MUA {currentTile.name.toUpperCase()} ({formatMoney(currentTile.buyPrice ?? 0)})
                </button>
                <button
                  onClick={() => void action('SkipBuy')}
                  className="bg-slate-700 hover:bg-slate-600 text-white font-bold py-2 px-3.5 rounded-full text-[13px] sm:text-sm cursor-pointer"
                >
                  Bỏ
                </button>
              </div>
            )}

            {gameState.phase === 'WaitUpgrade' && currentTile && (
              <div className="pointer-events-auto bg-slate-950/85 backdrop-blur border border-indigo-400/50 rounded-full px-2.5 py-1.5 flex items-center gap-1.5 shadow-xl">
                <button
                  onClick={() => void action('UpgradeFloor', currentTile.id)}
                  className="bg-indigo-500 hover:bg-indigo-400 text-white font-black py-2 px-4 rounded-full text-[13px] sm:text-sm cursor-pointer shadow"
                >
                  🏗️ NÂNG TẦNG (1 TỶ)
                </button>
                <button onClick={() => void action('SkipUpgrade')} className="bg-slate-700 text-white font-bold py-2 px-3.5 rounded-full text-[13px] sm:text-sm cursor-pointer">
                  Thôi
                </button>
              </div>
            )}

            {gameState.phase === 'WaitBus' && (
              <div className="pointer-events-auto bg-amber-400 text-slate-950 rounded-full px-4 py-2 font-black text-[13px] sm:text-sm shadow-lg">
                🚌 Chạm vào ô bất kỳ để bay tới!
              </div>
            )}

            {gameState.phase === 'WaitCardPick' && (
              <div className="pointer-events-auto bg-emerald-400 text-slate-950 rounded-full px-4 py-2 font-black text-[13px] sm:text-sm shadow-lg">
                🃏 Chọn 1 thẻ bài!
              </div>
            )}

            {gameState.phase === 'PayDebt' && gameState.pendingDebt && (
              <div className="pointer-events-auto bg-slate-950/85 backdrop-blur border border-red-400/50 rounded-full px-2.5 py-1.5 flex items-center gap-1.5 shadow-xl">
                <button onClick={() => void action('PayPendingDebt')} className="bg-emerald-500 text-slate-950 font-black py-2 px-3.5 rounded-full text-[13px] sm:text-sm cursor-pointer">
                  Trả {formatMoney(gameState.pendingDebt.amountMillion)}
                </button>
                <button onClick={() => setShowAssets(true)} className="bg-amber-400 text-slate-950 font-black py-2 px-3.5 rounded-full text-[13px] sm:text-sm cursor-pointer">
                  Cầm cố
                </button>
                <button onClick={() => void action('DeclareBankruptcy')} className="bg-red-600 text-white font-black py-2 px-3.5 rounded-full text-[13px] sm:text-sm cursor-pointer">
                  Phá sản
                </button>
              </div>
            )}

            {gameState.phase === 'PostAction' && (
              <button
                onClick={() => void action('EndTurn')}
                className="pointer-events-auto bg-gradient-to-b from-sky-400 to-blue-600 hover:brightness-110 active:scale-95 text-white font-black py-2.5 px-6 rounded-full shadow-lg border-[3px] border-white/90 cursor-pointer text-sm sm:text-base"
              >
                {gameState.canRollAgain ? '🎲 TUNG TIẾP (ĐÔI!)' : 'QUA LƯỢT ➔'}
              </button>
            )}
          </>
        ) : (
          <div className="bg-slate-950/75 backdrop-blur border border-white/15 px-4 py-2 rounded-full shadow text-[13px] sm:text-sm font-bold text-slate-200">
            ⏳ Lượt <span className="text-amber-300 font-black">{currentPlayer?.name}</span>
          </div>
        )}

        {/* NÚT MIC TRÒN GỌN NGAY CẠNH (y hệt nút Mic cam trong Ảnh 2 ZingPlay!) */}
        <button
          onClick={() => void (voiceJoined ? toggleVoiceMic() : toggleVoiceJoin())}
          title={voiceJoined ? (voiceMicMuted ? 'Bật Mic' : 'Tắt Mic') : 'Bật Voice Chat 4 người'}
          className={`pointer-events-auto w-12 h-12 rounded-full shadow-xl border-[3px] border-white flex items-center justify-center text-xl cursor-pointer transition active:scale-90 ${
            !voiceJoined
              ? 'bg-gradient-to-b from-orange-400 to-orange-600 text-white'
              : voiceMicMuted
                ? 'bg-red-600 text-white'
                : 'bg-emerald-500 text-white ring-2 ring-emerald-300'
          }`}
        >
          {!voiceJoined ? '🎙️' : voiceMicMuted ? '🔇' : '🎤'}
        </button>

        {voiceJoined && (
          <button
            onClick={toggleVoiceDeafen}
            title={voiceDeafened ? 'Bật loa phòng' : 'Tắt loa phòng'}
            className={`pointer-events-auto w-8 h-8 rounded-full shadow-lg border border-white/80 flex items-center justify-center text-xs cursor-pointer ${
              voiceDeafened ? 'bg-red-600 text-white' : 'bg-slate-900/90 text-white'
            }`}
          >
            {voiceDeafened ? '🔕' : '🔊'}
          </button>
        )}
      </div>
    </div>
  );
}
