import { useEffect, useState } from 'react';
import type { DrawnCardPopup } from '../store/useGameStore';
import type { PendingCardPick } from '../types/game';

interface CardFanModalProps {
  pendingPick: PendingCardPick | null;
  drawnCard: DrawnCardPopup | null;
  pickerName: string;
  isMyTurn: boolean;
  onPickCard: (index: number) => void;
  onDismiss: () => void;
}

type AnimStage = 'stacked' | 'fanned' | 'collapsing' | 'revealed';

export function CardFanModal({
  pendingPick,
  drawnCard,
  pickerName,
  isMyTurn,
  onPickCard,
  onDismiss,
}: CardFanModalProps) {
  const [stage, setStage] = useState<AnimStage>('stacked');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);

  const isVisible = Boolean(pendingPick || drawnCard);
  const deck = pendingPick?.deck ?? drawnCard?.deck ?? 'Chance';
  const cardCount = pendingPick?.cardCount ?? drawnCard?.cardCount ?? 16;

  // Nhịp 1: Khi bắt đầu chọn bài -> chụm lại 60ms rồi XÒE CÁNH QUẠT mượt mà
  useEffect(() => {
    if (pendingPick) {
      setPickedIdx(null);
      setHoveredIdx(null);
      setStage('stacked');
      const t = window.setTimeout(() => setStage('fanned'), 70);
      return () => window.clearTimeout(t);
    }
  }, [pendingPick]);

  // Nhịp 2 & 3: Khi server trả về thẻ đã rút -> THU GỌN toàn bộ lá thừa về tâm -> LẬT 3D lá đã chọn
  useEffect(() => {
    if (!drawnCard) return;
    setPickedIdx(drawnCard.chosenIndex);
    setStage('collapsing');
    const t = window.setTimeout(() => setStage('revealed'), 460);
    return () => window.clearTimeout(t);
  }, [drawnCard]);

  if (!isVisible) return null;

  const isChance = deck === 'Chance';
  const isTroll = deck === 'Troll';

  const deckTheme = isTroll
    ? {
        badge: '😈 THẺ TROLL',
        backBg: 'linear-gradient(145deg, #9333ea 0%, #581c87 100%)',
        headerBg: '#7e22ce',
        accent: '#e9d5ff',
        icon: '😈',
      }
    : isChance
      ? {
          badge: '🍀 CƠ HỘI',
          backBg: 'linear-gradient(145deg, #22c55e 0%, #15803d 100%)',
          headerBg: '#16a34a',
          accent: '#bbf7d0',
          icon: '🍀',
        }
      : {
          badge: '🎁 KHÍ VẬN',
          backBg: 'linear-gradient(145deg, #fb923c 0%, #ea580c 100%)',
          headerBg: '#ea580c',
          accent: '#fed7aa',
          icon: '🎁',
        };

  const handleClickCard = (index: number) => {
    if (!pendingPick || !isMyTurn || pickedIdx !== null) return;
    setPickedIdx(index);
    setStage('collapsing');
    onPickCard(index);
  };

  // Góc xòe cánh quạt cho N lá bài (ví dụ 16 lá từ -52° tới +52°)
  const maxAngle = Math.min(58, 22 + cardCount * 2.1);

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4 select-none"
      onClick={() => stage === 'revealed' && onDismiss()}
    >
      {/* Tiêu đề phía trên */}
      <div className="mb-4 text-center">
        <div
          className="inline-block px-5 py-1.5 rounded-full text-white font-black text-sm sm:text-base shadow-xl border-2 border-white"
          style={{ backgroundColor: deckTheme.headerBg }}
        >
          {deckTheme.badge} ({cardCount} THẺ)
        </div>
        <p className="mt-1.5 text-white font-bold text-xs sm:text-sm drop-shadow">
          {pendingPick
            ? isMyTurn
              ? '✨ Hãy chạm chọn 1 thẻ bài bất kỳ!'
              : `⏳ Đang chờ ${pickerName} chọn 1 thẻ bài...`
            : stage === 'collapsing'
              ? 'Đang thu bài & mở thẻ...'
              : 'Chạm vào thẻ hoặc bấm OK để tiếp tục'}
        </p>
      </div>

      {/* Sân khấu xòe bài cánh quạt & thu gọn */}
      <div
        className="relative w-full max-w-2xl h-64 sm:h-72 flex items-center justify-center"
        style={{ perspective: '1200px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Các lá bài xòe quạt (chỉ hiển thị trong lúc stacked / fanned / collapsing) */}
        {stage !== 'revealed' &&
          Array.from({ length: cardCount }).map((_, idx) => {
            const ratio = cardCount > 1 ? idx / (cardCount - 1) - 0.5 : 0; // -0.5 .. +0.5
            const angle = ratio * 2 * maxAngle;
            const spreadX = ratio * Math.min(460, cardCount * 26);
            const arcY = Math.pow(Math.abs(ratio) * 2, 2) * 44;

            const isChosen = pickedIdx === idx;
            const isHover = hoveredIdx === idx && stage === 'fanned' && isMyTurn;

            let transform = 'translate(0px, 24px) rotate(0deg) scale(0.85)';
            let opacity = 1;
            let zIndex = idx + 1;

            if (stage === 'fanned') {
              const liftY = isHover ? -34 : 0;
              const scale = isHover ? 1.14 : 1;
              transform = `translate(${spreadX}px, ${arcY + liftY}px) rotate(${angle}deg) scale(${scale})`;
              zIndex = isHover ? 100 : idx + 1;
            } else if (stage === 'collapsing') {
              if (isChosen) {
                // Lá được chọn trượt vào chính giữa và phóng lớn chuẩn bị lật!
                transform = 'translate(0px, -10px) rotate(0deg) scale(1.45)';
                zIndex = 200;
                opacity = 1;
              } else {
                // Toàn bộ các lá còn lại THU GỌN chụm lại về tâm và mờ dần
                transform = 'translate(0px, 60px) rotate(0deg) scale(0.55)';
                opacity = 0;
              }
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={!isMyTurn || !pendingPick || pickedIdx !== null}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                onClick={() => handleClickCard(idx)}
                style={{
                  transform,
                  opacity,
                  zIndex,
                  background: deckTheme.backBg,
                  transition: 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms ease',
                  transitionDelay: stage === 'fanned' ? `${idx * 18}ms` : '0ms',
                }}
                className={`absolute w-20 h-32 sm:w-24 sm:h-36 rounded-2xl border-[3px] border-white shadow-xl flex flex-col items-center justify-between p-2 ${
                  isMyTurn && pendingPick ? 'cursor-pointer' : 'cursor-default'
                } ${isHover ? 'ring-4 ring-amber-300 shadow-amber-400/50' : ''}`}
              >
                <span className="text-[10px] font-black text-white/80 self-start">#{idx + 1}</span>
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/20 border border-white/40 flex items-center justify-center text-2xl">
                  {deckTheme.icon}
                </div>
                <span className="text-[9px] font-black tracking-wider text-white/90">
                  {isChance ? 'CƠ HỘI' : 'KHÍ VẬN'}
                </span>
              </button>
            );
          })}

        {/* LÁ BÀI ĐÃ CHỌN: LẬT 3D LỘ NỘI DUNG */}
        {stage === 'revealed' && drawnCard && (
          <div
            className="w-72 sm:w-80 rounded-3xl overflow-hidden shadow-2xl border-4 border-white bg-white text-center animate-[cardFlipIn_0.45s_ease-out]"
            style={{ transformOrigin: 'center center' }}
          >
            <div
              className="py-3.5 px-4 text-white font-black text-sm tracking-wider flex items-center justify-center gap-2"
              style={{ backgroundColor: deckTheme.headerBg }}
            >
              <span>{deckTheme.badge}</span>
              <span className="text-xs bg-black/20 px-2 py-0.5 rounded-full">Lá #{drawnCard.chosenIndex + 1}</span>
            </div>
            <div className="p-6 space-y-3">
              <div className="text-4xl">{deckTheme.icon}</div>
              <h3 className="text-xl font-black text-slate-900 leading-snug">{drawnCard.title}</h3>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">{drawnCard.description}</p>
              <button
                onClick={onDismiss}
                className="mt-2 bg-sky-600 hover:bg-sky-700 active:scale-95 text-white font-black px-8 py-2.5 rounded-xl text-xs shadow cursor-pointer transition"
              >
                ĐÃ HIỂU (OK)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
