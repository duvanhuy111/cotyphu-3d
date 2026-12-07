import { useEffect, useState } from 'react';
import { CardFanModal } from './components/CardFanModal';
import { getCharacterForSlot, TILE_MAP } from './data/boardTiles';
import { BoardScene } from './scene/BoardScene';
import { soundService } from './services/soundService';
import { useGameStore } from './store/useGameStore';
import { formatMoney, type PlayerDto } from './types/game';

const EMOJI_LIST = ['😂', '😡', '👏', '💸', '🔥'];

// 4 góc màn hình chuẩn Business Tour
const CORNER_POSITIONS = [
  'top-2.5 left-2.5',       // P1: Trên-Trái
  'top-2.5 right-2.5',      // P2: Trên-Phải
  'bottom-2.5 left-2.5',    // P3: Dưới-Trái
  'bottom-2.5 right-2.5',   // P4: Dưới-Phải
];

function PlayerCornerCard({
  player,
  slotIndex,
  isMe,
  isActive,
  isSpeaking,
  isPeerInVoice,
  isMutedByMe,
  isRemoteMuted,
  voiceJoined,
  floatingEmoji,
  onToggleMutePeer,
}: {
  player: PlayerDto;
  slotIndex: number;
  isMe: boolean;
  isActive: boolean;
  isSpeaking: boolean;
  isPeerInVoice: boolean;
  isMutedByMe: boolean;
  isRemoteMuted: boolean;
  voiceJoined: boolean;
  floatingEmoji?: string;
  onToggleMutePeer: () => void;
}) {
  const preset = getCharacterForSlot(slotIndex);
  const avatarRight = slotIndex === 1 || slotIndex === 3;

  return (
    <div
      className={`pointer-events-auto fixed ${CORNER_POSITIONS[slotIndex % 4]} z-20 flex items-center gap-1.5 transition-transform ${
        avatarRight ? 'flex-row-reverse' : 'flex-row'
      } ${player.isBankrupt ? 'opacity-45 grayscale' : ''}`}
    >
      {/* Avatar Chibi vuông viền màu */}
      <div
        className={`relative w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-white p-1 shadow-xl border-[3px] shrink-0 overflow-hidden transition ${
          isSpeaking
            ? 'ring-4 ring-emerald-400 scale-105'
            : isActive
              ? 'ring-4 ring-amber-300 scale-105'
              : ''
        }`}
        style={{ borderColor: preset.color }}
      >
        <img src={preset.image} alt={player.name} className="w-full h-full object-contain" />
        {player.inJail && (
          <span className="absolute inset-0 bg-slate-900/50 flex items-center justify-center text-lg">🔒</span>
        )}
        {isSpeaking && (
          <span className="absolute -bottom-0.5 -right-0.5 bg-emerald-500 text-white text-[10px] rounded-full px-1 shadow">
            🎙️
          </span>
        )}
      </div>

      {/* Khung tên + Số tiền trắng viền màu kiểu Business Tour */}
      <div
        className="w-28 sm:w-44 rounded-2xl bg-white shadow-xl overflow-hidden border-[2.5px]"
        style={{ borderColor: preset.color }}
      >
        <div
          className="px-2.5 py-0.5 text-white text-[11px] sm:text-xs font-black flex items-center justify-between gap-1"
          style={{ backgroundColor: preset.color }}
        >
          <span className="truncate">
            {player.name} {isMe ? '★' : ''}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {!player.isConnected && <span className="text-[9px] bg-black/30 px-1 rounded">off</span>}
            {!isSpeaking && isRemoteMuted && isPeerInVoice && <span className="text-[10px]">🔇</span>}
            {voiceJoined && !isMe && isPeerInVoice && (
              <button
                onClick={onToggleMutePeer}
                title={isMutedByMe ? 'Bật tiếng người này' : 'Tắt tiếng người này'}
                className="bg-black/20 hover:bg-black/35 rounded px-1 text-[10px] cursor-pointer"
              >
                {isMutedByMe ? '🔇' : '🔊'}
              </button>
            )}
          </div>
        </div>
        <div className="px-2.5 py-1 flex items-center justify-between bg-white text-slate-900">
          <span className="text-xs sm:text-base font-black tracking-tight">
            {formatMoney(player.moneyMillion)}
          </span>
          <span className="text-sm">💵</span>
        </div>
      </div>

      {/* Emoji nổi */}
      {floatingEmoji && (
        <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-3xl animate-bounce drop-shadow-lg">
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
    rollSeq,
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
  } = useGameStore();

  const [joinCode, setJoinCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room') ?? '';
  });
  const [copied, setCopied] = useState(false);
  const [showAssets, setShowAssets] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showEmojiTray, setShowEmojiTray] = useState(false);
  const [showExitMenu, setShowExitMenu] = useState(false);
  const [inspectedTileId, setInspectedTileId] = useState<number | null>(null);
  const [resetCamCount, setResetCamCount] = useState(0);
  const [showIosTip, setShowIosTip] = useState(() => {
    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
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

    // Tự động mở khóa & phát nhạc nền ngay sau lần chạm đầu tiên (chuẩn Safari iPhone/Chrome)
    const unlock = () => soundService.unlockAndStartBgm();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [initListeners, tryAutoReconnect]);

  // 1. SẢNH CHỜ (Sáng sủa kiểu Business Tour Việt Nam)
  if (!gameState) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-4"
        style={{ background: 'radial-gradient(circle at 50% 30%, #e0f4ff 0%, #9ad6f7 65%, #73c2ee 100%)' }}
      >
        <div className="w-full max-w-md bg-white/95 backdrop-blur rounded-3xl shadow-2xl border-4 border-white p-6 space-y-5">
          <div className="text-center">
            <div className="inline-block bg-red-600 text-yellow-300 font-black text-[11px] px-3.5 py-1 rounded-full tracking-wider shadow-sm mb-2">
              🇻🇳 VÌ MỘT VIỆT NAM THỊNH VƯỢNG · 32 Ô
            </div>
            <h1 className="text-3xl font-black text-sky-900 tracking-tight">CỜ TỶ PHÚ 3D</h1>
            <p className="text-xs text-slate-500 mt-1 font-medium">Bàn cờ 3D Việt Nam · Voice Chat 4 người</p>

            {/* Preview 4 nhân vật Chibi */}
            <div className="flex justify-center gap-2 mt-3">
              {[0, 1, 2, 3].map((idx) => {
                const c = getCharacterForSlot(idx);
                return (
                  <div
                    key={c.id}
                    className="w-14 h-14 rounded-2xl bg-sky-50 border-2 p-1 shadow-sm"
                    style={{ borderColor: c.color }}
                  >
                    <img src={c.image} alt={c.name} className="w-full h-full object-contain" />
                  </div>
                );
              })}
            </div>
          </div>

          {showIosTip && (
            <div className="bg-sky-50 border border-sky-200 text-sky-900 text-xs px-3 py-2.5 rounded-xl flex items-start justify-between gap-2">
              <span>
                📱 <b>Chơi Full màn hình trên iPhone:</b> Bấm nút <b>Chia sẻ</b> ở thanh dưới Safari → chọn <b>Thêm vào Màn hình chính</b>!
              </span>
              <button onClick={() => setShowIosTip(false)} className="font-black text-sky-500 cursor-pointer">✕</button>
            </div>
          )}

          {errorToast && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-xl font-medium">
              {errorToast}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Tên của bạn</label>
            <input
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Ví dụ: Nam, Lan, Minh..."
              className="w-full border-2 border-sky-200 focus:border-sky-500 rounded-xl px-4 py-3 outline-none font-bold text-slate-800"
            />
          </div>

          <button
            onClick={() => void createRoom()}
            className="w-full bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 active:scale-[0.98] text-slate-950 font-black py-3.5 rounded-2xl shadow-lg shadow-amber-500/30 cursor-pointer transition"
          >
            🎲 TẠO PHÒNG MỚI (MAX 4 NGƯỜI)
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 text-[11px] text-slate-400 font-bold">HOẶC VÀO PHÒNG BẠN BÈ</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <div className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Mã 4 số"
              maxLength={6}
              className="flex-1 border-2 border-sky-200 focus:border-sky-500 rounded-xl px-4 py-3 outline-none text-center font-black tracking-widest text-lg text-slate-800"
            />
            <button
              onClick={() => void joinRoom(joinCode)}
              disabled={!joinCode.trim()}
              className="bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white font-black px-6 rounded-xl cursor-pointer shadow"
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
  const isMyTurn = gameState.currentPlayerId === playerId;
  const currentTile = me ? TILE_MAP[me.position] : undefined;
  const ownershipByTile = Object.fromEntries(gameState.ownerships.map((o) => [o.tileId, o]));
  const playerById = Object.fromEntries(gameState.players.map((p) => [p.id, p]));

  // 2. PHÒNG CHỜ (LOBBY)
  if (gameState.phase === 'Lobby') {
    const shareUrl = `${window.location.origin}?room=${gameState.roomCode}`;
    const copyLink = () => {
      void navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    };

    return (
      <div
        className="min-h-screen p-4 flex items-center justify-center"
        style={{ background: 'radial-gradient(circle at 50% 30%, #e0f4ff 0%, #9ad6f7 65%, #73c2ee 100%)' }}
      >
        <div className="w-full max-w-lg bg-white/95 rounded-3xl p-6 shadow-2xl border-4 border-white space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400">MÃ PHÒNG</p>
              <p className="text-4xl font-black tracking-widest text-sky-700">{gameState.roomCode}</p>
            </div>
            <button
              onClick={copyLink}
              className="bg-sky-100 hover:bg-sky-200 text-sky-900 px-4 py-2 rounded-xl text-xs font-black cursor-pointer"
            >
              {copied ? '✓ Đã copy link!' : '🔗 Copy link mời'}
            </button>
          </div>

          {showIosTip && (
            <div className="bg-sky-50 border border-sky-200 text-sky-900 text-xs px-3 py-2.5 rounded-xl flex items-start justify-between gap-2">
              <span>
                📱 <b>Chơi Full màn hình trên iPhone:</b> Bấm nút <b>Chia sẻ</b> ở thanh dưới Safari → chọn <b>Thêm vào Màn hình chính</b>!
              </span>
              <button onClick={() => setShowIosTip(false)} className="font-black text-sky-500 cursor-pointer">✕</button>
            </div>
          )}

          {errorToast && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-xl">
              {errorToast}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-400 uppercase">Người chơi ({gameState.players.length}/4)</p>
            {gameState.players.map((p, idx) => {
              const preset = getCharacterForSlot(idx);
              const isSpeaking = Boolean(speakingMap[p.id]);
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-2xl px-3 py-2 border-2 transition ${
                    isSpeaking ? 'bg-emerald-50 border-emerald-400' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-xl bg-white border-2 p-0.5 shrink-0"
                      style={{ borderColor: preset.color }}
                    >
                      <img src={preset.image} alt={preset.name} className="w-full h-full object-contain" />
                    </div>
                    <div>
                      <div className="font-black text-slate-800 text-sm">
                        {p.name} {p.id === playerId ? '(Bạn)' : ''}
                        {p.id === gameState.hostPlayerId ? ' 👑' : ''}
                        {isSpeaking ? ' 🎙️' : ''}
                      </div>
                      <div className="text-[11px] font-semibold" style={{ color: preset.color }}>
                        {preset.name}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                      p.isConnected ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {p.isConnected ? (p.isReady ? 'Sẵn sàng' : 'Đang chờ') : 'Mất mạng'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Voice Chat trong Phòng chờ */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex items-center justify-between gap-2">
            <div className="text-xs">
              <div className="font-black text-emerald-800">🎙️ Voice Chat 4 người</div>
              <div className="text-emerald-700/80">
                {voiceJoined
                  ? voiceConnectedPeers.length > 0
                    ? `🟢 Đã thông tiếng với ${voiceConnectedPeers.length} người bạn`
                    : voicePeers.length > 0
                      ? `🟡 Đang nối mạng âm thanh (${voicePeers.length} người)...`
                      : '🟢 Mic đã sẵn sàng (chờ bạn bè bấm Bật Voice)'
                  : 'Bấm bật để nói chuyện & thử mic'}
              </div>
            </div>
            <div className="flex gap-1.5">
              {voiceJoined && (
                <button
                  onClick={() => void toggleVoiceMic()}
                  className={`px-3 py-2 rounded-xl text-xs font-black cursor-pointer ${
                    voiceMicMuted ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'
                  }`}
                >
                  {voiceMicMuted ? '🔇 Tắt mic' : '🎤 Đang nói'}
                </button>
              )}
              <button
                onClick={() => void toggleVoiceJoin()}
                className={`px-3 py-2 rounded-xl text-xs font-black cursor-pointer ${
                  voiceJoined ? 'bg-slate-200 text-slate-800' : 'bg-emerald-600 text-white'
                }`}
              >
                {voiceJoined ? 'Rời Voice' : 'Bật Voice'}
              </button>
            </div>
          </div>

          {/* Luật nhóm */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2 text-xs text-slate-700">
            <p className="font-black text-slate-400 uppercase">Luật nhóm (Chủ phòng chỉnh)</p>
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
                className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white font-black py-3 rounded-2xl cursor-pointer shadow"
              >
                {me.isReady ? 'HỦY SẴN SÀNG' : 'SẴN SÀNG'}
              </button>
            )}
            {isHost && (
              <button
                onClick={() => void action('StartGame')}
                disabled={gameState.players.length < 2}
                className="flex-1 bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 text-slate-950 font-black py-3.5 rounded-2xl cursor-pointer shadow-lg"
              >
                🚀 BẮT ĐẦU VÁN ({gameState.players.length} NGƯỜI)
              </button>
            )}
            <button onClick={leaveLocal} className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-4 rounded-2xl text-xs font-black cursor-pointer">
              Thoát
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. MÀN HÌNH GAME 3D KIỂU BUSINESS TOUR (4 GÓC + CỘT NÚT PHẢI + BÀN CỜ ISOMETRIC 45°)
  const myOwnedTiles = gameState.ownerships.filter((o) => o.ownerId === playerId);
  const currentPlayer = gameState.players[gameState.currentPlayerIndex];
  const inspectedTile = inspectedTileId ? TILE_MAP[inspectedTileId] : null;
  const inspectedOwn = inspectedTileId ? ownershipByTile[inspectedTileId] : undefined;

  const handleSelectTile3D = (tileId: number) => {
    if (isMyTurn && gameState.phase === 'WaitBus' && me && tileId !== me.position) {
      void action('BusTravel', tileId);
      return;
    }
    setInspectedTileId(tileId);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none">
      {/* Khung 3D Isometric 45° + Nền xanh trời pastel */}
      <BoardScene
        gameState={gameState}
        myPlayerId={playerId}
        resetCameraCount={resetCamCount}
        rollSeq={rollSeq}
        onSelectTile={handleSelectTile3D}
      />

      {/* 4 THẺ NGƯỜI CHƠI ĐẶT Ở 4 GÓC MÀN HÌNH */}
      {gameState.players.map((p, idx) => (
        <PlayerCornerCard
          key={p.id}
          player={p}
          slotIndex={idx}
          isMe={p.id === playerId}
          isActive={p.id === gameState.currentPlayerId}
          isSpeaking={Boolean(speakingMap[p.id])}
          isPeerInVoice={voicePeers.includes(p.id)}
          isMutedByMe={Boolean(voiceMutedByMe[p.id])}
          isRemoteMuted={Boolean(remoteMutedMap[p.id])}
          voiceJoined={voiceJoined}
          floatingEmoji={emojis.find((e) => e.playerId === p.id)?.emoji}
          onToggleMutePeer={() => toggleMutePeer(p.id)}
        />
      ))}

      {/* DẢI THÔNG BÁO SỰ KIỆN MỚI NHẤT Ở GIỮA PHÍA TRÊN */}
      <div className="pointer-events-none fixed top-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 max-w-[44vw] sm:max-w-md">
        <div className="bg-white/90 backdrop-blur border border-sky-200 px-3.5 py-1 rounded-full shadow-md text-[11px] sm:text-xs font-bold text-slate-700 truncate max-w-full">
          {eventLog[0]?.message ?? `Phòng #${gameState.roomCode} · ${connected ? 'Online' : 'Đang nối lại...'}`}
        </div>
        {errorToast && (
          <div className="bg-red-600 text-white text-xs font-bold px-3.5 py-1 rounded-full shadow-lg">
            {errorToast}
          </div>
        )}
      </div>

      {/* CỘT NÚT TRÒN NỔI BÊN CẠNH PHẢI (giống Business Tour!) */}
      <div className="fixed right-2.5 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
        {/* Voice / Mic */}
        <button
          onClick={() => void (voiceJoined ? toggleVoiceMic() : toggleVoiceJoin())}
          title={voiceJoined ? (voiceMicMuted ? 'Bật Mic' : 'Tắt Mic') : 'Bật Voice Chat 4 người'}
          className={`w-11 h-11 rounded-full shadow-lg border-2 border-white flex items-center justify-center text-lg cursor-pointer transition hover:scale-105 ${
            !voiceJoined ? 'bg-sky-500 text-white' : voiceMicMuted ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'
          }`}
        >
          {!voiceJoined ? '🎙️' : voiceMicMuted ? '🔇' : '🎤'}
        </button>

        {/* Tắt/Bật loa phòng (khi đã vào voice) */}
        {voiceJoined && (
          <button
            onClick={toggleVoiceDeafen}
            title={voiceDeafened ? 'Bật loa phòng' : 'Tắt loa phòng'}
            className={`w-11 h-11 rounded-full shadow-lg border-2 border-white flex items-center justify-center text-lg cursor-pointer transition hover:scale-105 ${
              voiceDeafened ? 'bg-red-600 text-white' : 'bg-white text-slate-800'
            }`}
          >
            {voiceDeafened ? '🔕' : '🔊'}
          </button>
        )}

        {/* Emoji */}
        <div className="relative">
          <button
            onClick={() => setShowEmojiTray((v) => !v)}
            title="Gửi Emoji cảm xúc"
            className="w-11 h-11 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg border-2 border-white flex items-center justify-center text-lg cursor-pointer transition hover:scale-105"
          >
            😊
          </button>
          {showEmojiTray && (
            <div className="absolute right-13 top-1/2 -translate-y-1/2 bg-white/95 rounded-full px-2 py-1.5 shadow-xl border-2 border-sky-200 flex gap-1">
              {EMOJI_LIST.map((em) => (
                <button
                  key={em}
                  onClick={() => {
                    void action('SendEmoji', em);
                    setShowEmojiTray(false);
                  }}
                  className="w-8 h-8 rounded-full hover:bg-amber-100 flex items-center justify-center text-lg cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tài sản của tôi */}
        <button
          onClick={() => setShowAssets((v) => !v)}
          title="Đất & Tài sản của bạn"
          className="relative w-11 h-11 rounded-full bg-sky-500 hover:bg-sky-400 text-white shadow-lg border-2 border-white flex items-center justify-center text-lg cursor-pointer transition hover:scale-105"
        >
          🏠
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-black rounded-full w-5 h-5 flex items-center justify-center border border-white">
            {myOwnedTiles.length}
          </span>
        </button>

        {/* Nhật ký */}
        <button
          onClick={() => setShowLog((v) => !v)}
          title="Nhật ký ván chơi"
          className="w-11 h-11 rounded-full bg-white hover:bg-sky-50 text-slate-800 shadow-lg border-2 border-sky-200 flex items-center justify-center text-lg cursor-pointer transition hover:scale-105"
        >
          📜
        </button>

        {/* Reset góc nhìn 45° */}
        <button
          onClick={() => setResetCamCount((c) => c + 1)}
          title="Đặt lại góc nhìn Isometric 45°"
          className="w-11 h-11 rounded-full bg-white hover:bg-sky-50 text-slate-800 shadow-lg border-2 border-sky-200 flex items-center justify-center text-lg cursor-pointer transition hover:scale-105"
        >
          🎯
        </button>

        {/* Nhạc nền BGM */}
        <button
          onClick={toggleBgm}
          title={bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
          className={`w-11 h-11 rounded-full shadow-lg border-2 flex items-center justify-center text-base cursor-pointer transition hover:scale-105 ${
            bgmEnabled ? 'bg-violet-500 text-white border-white' : 'bg-white text-slate-400 border-sky-200'
          }`}
        >
          {bgmEnabled ? '🎵' : '🔇'}
        </button>

        {/* Toàn màn hình (Android / PC) */}
        <button
          onClick={toggleFullscreen}
          title="Bật/Tắt toàn màn hình"
          className="w-11 h-11 rounded-full bg-white hover:bg-sky-50 text-slate-800 shadow-lg border-2 border-sky-200 flex items-center justify-center text-base cursor-pointer transition hover:scale-105"
        >
          ⛶
        </button>

        {/* Âm thanh hiệu ứng */}
        <button
          onClick={toggleSound}
          title={soundEnabled ? 'Tắt âm thanh hiệu ứng' : 'Bật âm thanh hiệu ứng'}
          className="w-11 h-11 rounded-full bg-white hover:bg-sky-50 text-slate-800 shadow-lg border-2 border-sky-200 flex items-center justify-center text-base cursor-pointer transition hover:scale-105"
        >
          {soundEnabled ? '🔔' : '🔕'}
        </button>

        {/* Menu Thoát / Chơi lại */}
        <button
          onClick={() => setShowExitMenu(true)}
          title="Thoát phòng / Chơi lại ván mới"
          className="w-11 h-11 rounded-full bg-red-500 hover:bg-red-600 text-white shadow-lg border-2 border-white flex items-center justify-center text-base cursor-pointer transition hover:scale-105"
        >
          🚪
        </button>
      </div>

      {/* POPUP THOÁT PHÒNG / CHƠI LẠI TỪ ĐẦU */}
      {showExitMenu && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowExitMenu(false)}
        >
          <div
            className="w-full max-w-xs bg-white text-slate-900 rounded-3xl p-5 shadow-2xl border-4 border-white space-y-3 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-slate-900">Tùy chọn ván chơi</h3>
            <p className="text-xs text-slate-500">
              Bạn muốn rời khỏi phòng hay bắt đầu lại ván mới?
            </p>
            <div className="space-y-2 pt-1">
              {isHost && (
                <button
                  onClick={() => {
                    setShowExitMenu(false);
                    void action('PlayAgain');
                  }}
                  className="w-full bg-amber-400 hover:bg-amber-500 text-slate-950 font-black py-2.5 rounded-xl text-sm cursor-pointer shadow"
                >
                  🔄 Chơi lại từ đầu (Về Phòng chờ)
                </button>
              )}
              <button
                onClick={() => {
                  setShowExitMenu(false);
                  leaveLocal();
                }}
                className="w-full bg-red-500 hover:bg-red-600 text-white font-black py-2.5 rounded-xl text-sm cursor-pointer shadow"
              >
                🚪 Rời phòng về Sảnh chính
              </button>
              <button
                onClick={() => setShowExitMenu(false)}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs cursor-pointer"
              >
                Tiếp tục chơi
              </button>
            </div>
          </div>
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

      {/* POPUP XEM THÔNG TIN Ô ĐẤT CÓ ẢNH BIỂU TƯỢNG ĐỊA DANH */}
      {inspectedTile && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/35 p-4"
          onClick={() => setInspectedTileId(null)}
        >
          <div
            className="w-full max-w-xs bg-white text-slate-900 rounded-3xl overflow-hidden shadow-2xl border-4 border-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 text-white font-black flex items-center justify-between"
              style={{ backgroundColor: inspectedTile.color }}
            >
              <span>
                Ô {inspectedTile.id.toString().padStart(2, '0')} · {inspectedTile.name}
              </span>
              <button onClick={() => setInspectedTileId(null)} className="text-white/80 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            {inspectedTile.landmarkImage && (
              <div className="bg-sky-50 py-3 px-4 flex flex-col items-center border-b border-slate-100">
                <img
                  src={inspectedTile.landmarkImage}
                  alt={inspectedTile.name}
                  className="w-28 h-28 object-contain drop-shadow"
                />
                {inspectedTile.landmarkLabel && (
                  <span className="text-[11px] font-bold text-sky-800 mt-1">{inspectedTile.landmarkLabel}</span>
                )}
              </div>
            )}

            <div className="p-4 space-y-1.5 text-xs">
              {inspectedTile.buyPrice ? (
                <>
                  <div className="flex justify-between">
                    <span>Mua đất (xây tầng 1):</span>
                    <b className="text-emerald-700">{formatMoney(inspectedTile.buyPrice)}</b>
                  </div>
                  {inspectedTile.type === 'City' && (
                    <div className="flex justify-between">
                      <span>Xây thêm 1 tầng:</span>
                      <b>1 Tỷ</b>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Cầm cố:</span>
                    <b>{formatMoney(inspectedTile.mortgage ?? 0)}</b>
                  </div>
                  {inspectedTile.fees && (
                    <div className="bg-slate-100 rounded-xl p-2 mt-2 space-y-1">
                      <div className="font-bold text-slate-600">Phí tham quan:</div>
                      {inspectedTile.fees.map((f, i) => (
                        <div key={i} className="flex justify-between">
                          <span>{inspectedTile.type === 'City' ? `Tầng ${i + 1}` : `Sở hữu ${i + 1} khu`}</span>
                          <b className="text-blue-700">{formatMoney(f)}</b>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-slate-200 flex justify-between">
                    <span>Chủ sở hữu:</span>
                    <b>
                      {inspectedOwn
                        ? `${playerById[inspectedOwn.ownerId]?.name} (Tầng ${inspectedOwn.floors})`
                        : 'Chưa có chủ'}
                    </b>
                  </div>
                </>
              ) : (
                <p className="text-slate-600 text-center">Ô chức năng đặc biệt trên bàn cờ 32 ô.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* NGĂN KÉO TÀI SẢN CÓ THUMBNAIL BIỂU TƯỢNG ĐỊA DANH */}
      {showAssets && (
        <div className="fixed top-20 right-16 z-30 w-72 max-h-[62vh] overflow-y-auto bg-white/95 border-2 border-sky-200 rounded-2xl p-3 space-y-2 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase text-sky-900">Đất của bạn ({myOwnedTiles.length})</h2>
            <button onClick={() => setShowAssets(false)} className="text-slate-400 hover:text-slate-700 text-xs cursor-pointer font-bold">
              Đóng ✕
            </button>
          </div>
          {myOwnedTiles.length === 0 ? (
            <p className="text-xs text-slate-400">Chưa sở hữu tỉnh thành nào.</p>
          ) : (
            myOwnedTiles.map((own) => {
              const t = TILE_MAP[own.tileId];
              return (
                <div key={own.tileId} className="bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {t.landmarkImage && (
                      <img src={t.landmarkImage} alt={t.name} className="w-9 h-9 object-contain shrink-0 bg-white rounded-lg p-0.5 border border-slate-200" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                        {t.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {own.mortgaged ? 'Đang cầm cố' : t.type === 'City' ? `Tầng ${own.floors}/4` : 'Khu nghỉ dưỡng'}
                      </div>
                    </div>
                  </div>
                  {isMyTurn && (gameState.phase === 'PostAction' || gameState.phase === 'PayDebt') && (
                    <div className="flex gap-1 shrink-0">
                      {own.floors > 1 && !own.mortgaged && (
                        <button onClick={() => void action('SellFloor', own.tileId)} className="bg-amber-100 text-amber-800 px-2 py-1 rounded-lg font-bold cursor-pointer">
                          -Tầng
                        </button>
                      )}
                      {!own.mortgaged && own.floors === 1 && (
                        <button onClick={() => void action('Mortgage', own.tileId)} className="bg-red-100 text-red-700 px-2 py-1 rounded-lg font-bold cursor-pointer">
                          Cầm cố
                        </button>
                      )}
                      {own.mortgaged && gameState.phase === 'PostAction' && (
                        <button onClick={() => void action('Unmortgage', own.tileId)} className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded-lg font-bold cursor-pointer">
                          Chuộc
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* NGĂN KÉO NHẬT KÝ SỰ KIỆN */}
      {showLog && (
        <div className="fixed top-20 right-16 z-30 w-72 max-h-[55vh] overflow-y-auto bg-white/95 border-2 border-sky-200 rounded-2xl p-3 space-y-1.5 shadow-2xl text-xs text-slate-700">
          <div className="flex items-center justify-between mb-1">
            <h2 className="font-black uppercase text-sky-900">Nhật ký ván chơi</h2>
            <button onClick={() => setShowLog(false)} className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer">
              Đóng ✕
            </button>
          </div>
          {eventLog.map((ev, i) => (
            <div key={i} className="border-b border-slate-100 pb-1">
              • {ev.message}
            </div>
          ))}
        </div>
      )}

      {/* THANH HÀNH ĐỘNG CHÍNH Ở CHÍNH GIỮA CẠNH DƯỚI */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[92vw]">
        {gameState.phase === 'GameOver' ? (
          <div className="pointer-events-auto bg-white/95 border-4 border-amber-400 rounded-3xl px-6 py-3 shadow-2xl text-center space-y-2">
            <div className="text-base font-black text-amber-600">
              🏆 {playerById[gameState.winnerPlayerId ?? '']?.name} TRỞ THÀNH TỶ PHÚ!
            </div>
            {isHost && (
              <button
                onClick={() => void action('PlayAgain')}
                className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black px-6 py-2 rounded-xl cursor-pointer shadow"
              >
                CHƠI VÁN MỚI
              </button>
            )}
          </div>
        ) : isMyTurn ? (
          <div className="pointer-events-auto bg-white/95 backdrop-blur border-2 border-sky-200 rounded-2xl p-2 shadow-2xl flex items-center gap-2">
            {gameState.phase === 'WaitRoll' && !me?.inJail && (
              <button
                onClick={() => void action('RollDice')}
                className="bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 active:scale-95 text-slate-950 font-black py-2.5 px-7 rounded-xl shadow-md cursor-pointer transition text-sm sm:text-base"
              >
                🎲 TUNG XÚC XẮC
              </button>
            )}

            {gameState.phase === 'WaitRoll' && me?.inJail && (
              <>
                <button onClick={() => void action('ResolveJail', 'roll')} className="bg-sky-600 text-white font-black py-2 px-3 rounded-xl text-xs cursor-pointer">
                  🎲 Đổ đôi
                </button>
                <button onClick={() => void action('ResolveJail', 'pay')} className="bg-amber-400 text-slate-950 font-black py-2 px-3 rounded-xl text-xs cursor-pointer">
                  Trả 1 Tỷ
                </button>
                {me.jailFreeCards > 0 && (
                  <button onClick={() => void action('ResolveJail', 'card')} className="bg-emerald-600 text-white font-black py-2 px-3 rounded-xl text-xs cursor-pointer">
                    Thẻ Ra tù ({me.jailFreeCards})
                  </button>
                )}
              </>
            )}

            {gameState.phase === 'WaitBuy' && currentTile && (
              <div className="flex items-center gap-2">
                {currentTile.landmarkImage && (
                  <img src={currentTile.landmarkImage} alt={currentTile.name} className="w-10 h-10 object-contain rounded-lg bg-sky-50 p-0.5" />
                )}
                <button
                  onClick={() => void action('BuyProperty')}
                  className="bg-emerald-500 hover:bg-emerald-600 text-white font-black py-2.5 px-4 rounded-xl text-xs sm:text-sm cursor-pointer shadow"
                >
                  MUA {currentTile.name.toUpperCase()} ({formatMoney(currentTile.buyPrice ?? 0)})
                </button>
                <button
                  onClick={() => void action('SkipBuy')}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-2.5 px-3 rounded-xl text-xs cursor-pointer"
                >
                  Bỏ qua
                </button>
              </div>
            )}

            {gameState.phase === 'WaitUpgrade' && currentTile && (
              <>
                <button
                  onClick={() => void action('UpgradeFloor', currentTile.id)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-black py-2.5 px-4 rounded-xl text-xs sm:text-sm cursor-pointer shadow"
                >
                  🏗️ XÂY THÊM TẦNG (1 TỶ)
                </button>
                <button
                  onClick={() => void action('SkipUpgrade')}
                  className="bg-slate-200 text-slate-700 font-bold py-2.5 px-3 rounded-xl text-xs cursor-pointer"
                >
                  Thôi
                </button>
              </>
            )}

            {gameState.phase === 'WaitBus' && (
              <div className="px-4 py-2 text-amber-800 bg-amber-100 rounded-xl font-black text-xs">
                🚌 Chạm vào bất kỳ ô nào đang sáng trên bàn cờ để bay tới!
              </div>
            )}

            {gameState.phase === 'WaitCardPick' && (
              <div className="px-4 py-2 text-emerald-800 bg-emerald-100 rounded-xl font-black text-xs">
                🃏 Hãy chọn 1 thẻ bài trên màn hình!
              </div>
            )}

            {gameState.phase === 'PayDebt' && gameState.pendingDebt && (
              <>
                <button onClick={() => void action('PayPendingDebt')} className="bg-emerald-600 text-white font-black py-2 px-3 rounded-xl text-xs cursor-pointer">
                  TRẢ NỢ {formatMoney(gameState.pendingDebt.amountMillion)}
                </button>
                <button onClick={() => setShowAssets(true)} className="bg-amber-400 text-slate-950 font-black py-2 px-3 rounded-xl text-xs cursor-pointer">
                  Cầm cố
                </button>
                <button onClick={() => void action('DeclareBankruptcy')} className="bg-red-600 text-white font-black py-2 px-3 rounded-xl text-xs cursor-pointer">
                  Phá sản
                </button>
              </>
            )}

            {gameState.phase === 'PostAction' && (
              <button
                onClick={() => void action('EndTurn')}
                className="bg-sky-600 hover:bg-sky-700 text-white font-black py-2.5 px-6 rounded-xl shadow cursor-pointer text-sm"
              >
                {gameState.canRollAgain ? '🎲 TUNG TIẾP (ĐỔ ĐÔI!)' : 'KẾT THÚC LƯỢT ➔'}
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white/85 backdrop-blur border border-sky-200 px-4 py-1.5 rounded-full shadow text-xs font-bold text-slate-600">
            ⏳ Đang chờ <span className="text-sky-700 font-black">{currentPlayer?.name}</span>...
          </div>
        )}
      </div>
    </div>
  );
}
