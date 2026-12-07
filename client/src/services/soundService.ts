const BGM_URL = `${import.meta.env.BASE_URL}audio/nhac_nen.mp3`;
// v2: mặc định mới 20% (bỏ giá trị 50% cũ đã lưu)
const BGM_VOLUME_KEY = 'cotyphu_bgm_volume_v2';
const BGM_DEFAULT_VOLUME = 0.2;

/** Các loại nhạc sự kiện: mỗi lần phát random 1 bài trong thư mục tương ứng (public/audio/<tên>/1.mp3, 2.mp3…). */
export type SfxKind = 'win' | 'lose' | 'jail' | 'money' | 'visit' | 'lucky' | 'unlucky' | 'warn';
const SFX_DIRS: Record<SfxKind, { dir: string; count: number }> = {
  win: { dir: 'thang', count: 6 },
  lose: { dir: 'thua', count: 7 },
  jail: { dir: 'vo_tu', count: 4 },
  money: { dir: 'tien', count: 5 },
  visit: { dir: 'tham_tu', count: 2 },
  lucky: { dir: 'hen', count: 2 },
  unlucky: { dir: 'xui', count: 2 },
  warn: { dir: 'nguy_co', count: 2 },
};
const sfxUrl = (kind: SfxKind, n: number) => `${import.meta.env.BASE_URL}audio/${SFX_DIRS[kind].dir}/${n}.mp3`;
/** Hệ số giảm nhạc nền khi có người đang nói trên Voice Chat */
const BGM_DUCK_FACTOR = 0.22;

function once(fn?: () => void): () => void {
  let called = false;
  return () => {
    if (called) return;
    called = true;
    fn?.();
  };
}

class SoundService {
  private static loadBgmVolume(): number {
    try {
      const v = Number(localStorage.getItem(BGM_VOLUME_KEY));
      if (localStorage.getItem(BGM_VOLUME_KEY) !== null && Number.isFinite(v)) return Math.min(1, Math.max(0, v));
    } catch { /* bỏ qua */ }
    return BGM_DEFAULT_VOLUME;
  }

  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmRunning = false;
  private bgmPrimed = false;
  /** Độ to nhạc nền 0..1 (lưu lại cho lần sau) */
  public bgmVolume = SoundService.loadBgmVolume();
  private voiceDucked = false;
  /** Đang phát nhạc thắng / thua: hạ nhạc nền xuống cho dễ nghe */
  private resultPlaying = false;
  private resultAudio: HTMLAudioElement | null = null;

  public enabled = true;
  public bgmEnabled = true;
  public voiceAnnouncerEnabled = true;

  constructor() {
    // Nạp sớm danh sách giọng để lần đọc đầu tiên đã biết máy có giọng Việt hay không
    if (typeof window !== 'undefined') this.loadVoices();
  }

  private ensureCtx(): AudioContext | null {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmTargetGain();
      this.bgmGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Mở khóa AudioContext & tự động phát nhạc nền sau cú chạm/click đầu tiên (chuẩn iPhone Safari).
   */
  unlockAndStartBgm(): boolean {
    const ctx = this.ensureCtx();
    this.unlockSpeech();
    if (!ctx) return true;
    if (this.bgmEnabled && this.inGame) {
      if (!this.bgmRunning) this.startBgmLoop();
    } else if (!this.bgmPrimed) {
      // Điện thoại chỉ cho phát nhạc về sau nếu thẻ audio đã được phát 1 lần trong lúc chạm:
      // phát rồi dừng ngay để 'mở khóa' sẵn cho lúc vào ván.
      const audio = this.ensureBgmAudio();
      if (audio) {
        this.bgmPrimed = true;
        void audio.play().then(() => { if (!this.bgmRunning) audio.pause(); }).catch(() => { this.bgmPrimed = false; });
      }
    }
    return ctx.state === 'running';
  }

  /** Nhạc nền chỉ chạy khi đang trong ván (không phát ở màn hình chính / phòng chờ). */
  private inGame = false;
  setInGame(on: boolean) {
    if (this.inGame === on) return;
    this.inGame = on;
    if (on && this.bgmEnabled && !this.bgmRunning && this.ensureCtx()) this.startBgmLoop();
    else if (!on && this.bgmRunning) this.stopBgmLoop();
  }

  /** WAV im lặng 0.1 giây, dùng để "mở khóa" thẻ <audio> trong lúc người dùng chạm. */
  private static silentWavUrl(): string {
    const n = 800;
    const v = new DataView(new ArrayBuffer(44 + n));
    const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    str(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
  }
  private speechUnlocked = false;

  /**
   * Điện thoại (iPhone, Chrome Android) chỉ cho đọc giọng / phát <audio> tự động
   * nếu trước đó đã phát 1 lần TRONG lúc người dùng chạm. Gọi hàm này trong sự kiện chạm.
   */
  private unlockSpeech() {
    if (this.speechUnlocked) return;
    this.speechUnlocked = true;
    try {
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        u.lang = 'vi-VN';
        window.speechSynthesis.speak(u);
        this.loadVoices();
      }
    } catch {
      // bỏ qua
    }
    try {
      // Tạo sẵn 1 thẻ audio đã mở khóa, sau này chỉ đổi src để đọc giọng online
      const audio = new Audio(SoundService.silentWavUrl());
      audio.volume = 0;
      void audio.play().then(() => { audio.volume = 0.95; }).catch(() => {});
      this.fallbackAudio = audio;
    } catch {
      // bỏ qua
    }
    try {
      // Thẻ audio riêng cho nhạc thắng / thua, mở khóa sẵn như trên
      const r = new Audio(SoundService.silentWavUrl());
      r.volume = 0;
      void r.play().then(() => { r.volume = 0.9; }).catch(() => {});
      this.resultAudio = r;
    } catch {
      // bỏ qua
    }
  }

  /**
   * Phát 1 bài nhạc sự kiện (random trong thư mục của loại đó). Nhạc nền tạm nhỏ lại trong lúc phát.
   * @param pick  nếu có: chọn bài theo số này (cùng số => mọi máy phát cùng 1 bài), không có thì random.
   * @param onDone gọi 1 lần khi phát xong (hoặc không phát được / hiệu ứng đang tắt).
   */
  playSfx(kind: SfxKind, opts: { pick?: number; onDone?: () => void } = {}) {
    const { count } = SFX_DIRS[kind];
    const done = once(opts.onDone);
    // Nhạc thắng / thua BẮT BUỘC phát, không phụ thuộc công tắc hiệu ứng & nhạc meme
    const mandatory = kind === 'win' || kind === 'lose';
    if (!this.enabled && !mandatory) { done(); return; }
    try {
      const n = opts.pick !== undefined ? (Math.abs(Math.floor(opts.pick)) % count) + 1 : Math.floor(Math.random() * count) + 1;
      const audio = this.resultAudio ?? new Audio();
      this.resultAudio = audio;
      audio.pause();
      audio.onended = audio.onerror = () => {
        this.resultPlaying = false;
        this.applyBgmGain(0.3);
        done();
      };
      audio.src = sfxUrl(kind, n);
      audio.volume = 0.9;
      this.resultPlaying = true;
      this.applyBgmGain(0.05);
      void audio.play().catch(() => {
        this.resultPlaying = false;
        this.applyBgmGain(0.1);
        done();
      });
    } catch {
      this.resultPlaying = false;
      done();
    }
  }

  /** Giữ tên cũ cho nhạc thắng / thua. */
  playResultMusic(kind: 'win' | 'lose', onDone?: () => void) {
    this.playSfx(kind, { onDone });
  }

  /** Mức âm lượng thực tế của nhạc nền: tắt = 0, đang có người nói Voice Chat thì hạ nhỏ. */
  private bgmTargetGain(): number {
    if (!this.bgmEnabled) return 0;
    const duck = this.voiceDucked || this.resultPlaying ? BGM_DUCK_FACTOR : 1;
    return this.bgmVolume * duck;
  }

  private applyBgmGain(smooth = 0.08) {
    if (!this.ctx || !this.bgmGain) return;
    this.bgmGain.gain.setTargetAtTime(this.bgmTargetGain(), this.ctx.currentTime, smooth);
  }

  setBgmEnabled(on: boolean) {
    this.bgmEnabled = on;
    if (!this.ensureCtx()) return;
    this.applyBgmGain();

    if (on && this.inGame && !this.bgmRunning) {
      this.startBgmLoop();
    } else if (!on && this.bgmRunning) {
      this.stopBgmLoop();
    }
  }

  /** Chỉnh độ to nhạc nền (0..1) và nhớ lại cho lần sau. Kéo lên > 0 thì tự bật lại nhạc nếu đang tắt tiếng. */
  setBgmVolume(v: number) {
    this.bgmVolume = Math.min(1, Math.max(0, v));
    try { localStorage.setItem(BGM_VOLUME_KEY, String(this.bgmVolume)); } catch { /* bỏ qua */ }
    this.applyBgmGain(0.03);
  }

  /**
   * Tự giảm nhỏ nhạc nền khi có người đang nói trên Voice Chat để nghe giọng rõ nét.
   */
  setVoiceDucking(isSomeoneSpeaking: boolean) {
    if (this.voiceDucked === isSomeoneSpeaking) return;
    this.voiceDucked = isSomeoneSpeaking;
    this.applyBgmGain(0.12);
  }

  /** Tạo (1 lần) thẻ audio phát file nhạc nền và nối vào bgmGain, để chỉnh to nhỏ được cả trên iPhone. */
  private ensureBgmAudio(): HTMLAudioElement | null {
    if (this.bgmAudio) return this.bgmAudio;
    const ctx = this.ensureCtx();
    if (!ctx || !this.bgmGain) return null;
    try {
      const audio = new Audio(BGM_URL);
      audio.loop = true;
      audio.preload = 'auto';
      ctx.createMediaElementSource(audio).connect(this.bgmGain);
      this.bgmAudio = audio;
    } catch {
      return null;
    }
    return this.bgmAudio;
  }

  private startBgmLoop() {
    const audio = this.ensureBgmAudio();
    if (!audio) return;
    this.bgmRunning = true;
    this.applyBgmGain();
    void audio.play().catch(() => {
      // Bị chặn tự phát (chưa chạm màn hình): lần chạm sau sẽ thử lại
      this.bgmRunning = false;
    });
  }

  private stopBgmLoop() {
    this.bgmRunning = false;
    this.bgmAudio?.pause();
  }

  // ----------------- Hiệu ứng âm thanh SFX -----------------

  private tone(freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', volume = 0.14, endFreq?: number) {
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playDiceRoll() {
    [0, 0.07, 0.15, 0.24, 0.35, 0.48].forEach((offset, i) => {
      this.tone(320 + i * 55 + Math.random() * 80, offset, 0.055, 'triangle', 0.12, 180);
    });
  }

  playHop() {
    this.tone(280, 0, 0.09, 'sine', 0.11, 520);
  }

  playCashGain() {
    this.tone(1046, 0, 0.12, 'sine', 0.14);
    this.tone(1318, 0.09, 0.16, 'sine', 0.15);
    this.tone(1568, 0.18, 0.24, 'sine', 0.14);
  }

  playCashPay() {
    this.tone(520, 0, 0.12, 'triangle', 0.12, 340);
    this.tone(340, 0.11, 0.18, 'triangle', 0.1, 220);
  }

  playBuild() {
    this.tone(200, 0, 0.08, 'square', 0.08, 120);
    this.tone(660, 0.08, 0.14, 'triangle', 0.12, 880);
  }

  playJail() {
    this.tone(440, 0, 0.2, 'sawtooth', 0.08, 220);
    this.tone(220, 0.22, 0.28, 'sawtooth', 0.08, 140);
  }

  playCard() {
    this.tone(480, 0, 0.07, 'sine', 0.1, 760);
    this.tone(760, 0.07, 0.11, 'sine', 0.1, 980);
  }

  playVictory() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => {
      this.tone(f, i * 0.12, i === 5 ? 0.45 : 0.14, 'triangle', 0.16);
    });
  }

  /** Nhạc chúc mừng tươi vui khi vào ô may mắn / thẻ tốt */
  playLuckyFanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, i * 0.085, i === 3 ? 0.35 : 0.14, 'triangle', 0.16);
    });
  }

  /** Nhạc "toang" tiếc nuối kiểu sad trombone (wah-wah-wah-waaaah) khi vào ô xui / mất tiền */
  playUnluckyTrombone() {
    this.tone(392.0, 0, 0.18, 'sawtooth', 0.09, 370);
    this.tone(369.99, 0.2, 0.18, 'sawtooth', 0.09, 349);
    this.tone(349.23, 0.4, 0.18, 'sawtooth', 0.09, 330);
    this.tone(329.63, 0.6, 0.42, 'sawtooth', 0.09, 277);
  }

  /** Nhạc kèn hào hứng khi vào Bến Xe (Ô 17) */
  playBusJingle() {
    this.tone(440, 0, 0.1, 'triangle', 0.14);
    this.tone(554.37, 0.11, 0.1, 'triangle', 0.14);
    this.tone(659.25, 0.22, 0.25, 'triangle', 0.15);
  }

  /** Nhạc nhẹ nhàng an toàn (Thăm tù Ô 25) */
  playSafeChime() {
    this.tone(587.33, 0, 0.14, 'sine', 0.12);
    this.tone(880, 0.12, 0.22, 'sine', 0.12);
  }

  /**
   * Đọc giọng nói Tiếng Việt chúc mừng / tiếc nuối theo đúng ý nghĩa ô & thẻ vừa vào.
   */
  private viVoice: SpeechSynthesisVoice | null = null;
  private fallbackAudio: HTMLAudioElement | null = null;

  /** Tốc độ đọc: 1 = bình thường. Tăng số này để đọc nhanh hơn. */
  private static readonly SPEECH_SPEED = 1.35;
  private voicesListening = false;
  /** Nạp danh sách giọng (bất đồng bộ trên Chrome / điện thoại) và theo dõi khi danh sách thay đổi. */
  private loadVoices() {
    if (!('speechSynthesis' in window)) return;
    if (!this.viVoice) this.viVoice = this.pickVietnameseVoice();
    if (!this.voicesListening) {
      this.voicesListening = true;
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        this.viVoice = this.pickVietnameseVoice();
      });
    }
  }

  /** Chọn giọng tiếng Việt tốt nhất có trên máy (ưu tiên Google / Microsoft Neural). */
  private pickVietnameseVoice(): SpeechSynthesisVoice | null {
    const voices = window.speechSynthesis.getVoices();
    const vi = voices.filter((v) => {
      const l = v.lang.toLowerCase().replace('_', '-');
      return l === 'vi' || l.startsWith('vi-') || /vietnam|tiếng việt|hoaimy|namminh/i.test(v.name);
    });
    if (vi.length === 0) return null;
    const score = (v: SpeechSynthesisVoice) =>
      (/natural|online|neural|google|hoaimy|namminh/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
    return vi.sort((a, b) => score(b) - score(a))[0];
  }

  private speakViaOnlineTts(text: string, onDone?: () => void) {
    try {
      const url =
        'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' +
        encodeURIComponent(text.slice(0, 190));
      // Dùng lại thẻ audio đã mở khóa (điện thoại chặn thẻ audio mới tạo ngoài cú chạm)
      const audio = this.fallbackAudio ?? new Audio();
      audio.pause();
      audio.src = url;
      audio.volume = 0.95;
      audio.defaultPlaybackRate = SoundService.SPEECH_SPEED;
      audio.playbackRate = SoundService.SPEECH_SPEED;
      this.fallbackAudio = audio;
      audio.onended = audio.onerror = () => onDone?.();
      void audio.play().catch(() => onDone?.());
    } catch {
      onDone?.();
    }
  }

  /**
   * Đọc giọng Tiếng Việt. Nếu máy không có giọng vi-VN (vd Chrome/Windows chưa cài)
   * thì dùng TTS online tiếng Việt, không để trình duyệt đọc bằng giọng Anh.
   */
  /**
   * @param onDone gọi 1 lần khi ĐỌC XONG (hoặc đọc không được / giọng đọc đang tắt),
   *               dùng để phát nhạc ngay sau lời thông báo.
   */
  speakVietnamese(text: string, mood: 'lucky' | 'unlucky' | 'neutral' = 'neutral', onDone?: () => void) {
    let finished = false;
    // Phòng khi trình duyệt không bao giờ báo 'đọc xong': tối đa 15 giây
    const safety = onDone ? window.setTimeout(() => done(), 15000) : 0;
    const done = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safety);
      onDone?.();
    };
    if (!this.voiceAnnouncerEnabled || typeof window === 'undefined') { done(); return; }
    if (!('speechSynthesis' in window)) {
      this.speakViaOnlineTts(text, done);
      return;
    }
    try {
      const synth = window.speechSynthesis;
      this.loadVoices();
      if (!this.viVoice) {
        // Máy KHÔNG có giọng tiếng Việt (hoặc danh sách giọng chưa nạp xong):
        // đọc bằng giọng Việt online, tuyệt đối không để máy đọc bằng giọng Anh.
        this.speakViaOnlineTts(text, done);
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'vi-VN';
      utter.voice = this.viVoice;
      const speed = SoundService.SPEECH_SPEED;
      utter.rate = mood === 'lucky' ? speed * 1.05 : mood === 'unlucky' ? speed * 0.95 : speed;
      utter.pitch = mood === 'lucky' ? 1.1 : mood === 'unlucky' ? 0.92 : 1.0;
      utter.volume = 0.95;
      utter.onend = utter.onerror = () => done();
      if (synth.speaking || synth.pending) {
        synth.cancel();
        // Chrome Android hay "nuốt" câu nói nếu speak() ngay sau cancel()
        window.setTimeout(() => synth.speak(utter), 80);
      } else {
        synth.resume();
        synth.speak(utter);
      }
    } catch {
      this.speakViaOnlineTts(text, done);
    }
  }
}

export const soundService = new SoundService();
