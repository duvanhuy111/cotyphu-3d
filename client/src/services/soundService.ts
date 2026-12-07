// Giai điệu vui tươi, êm tai kiểu board game (C -> Am -> F -> G, 110 BPM)
const MELODY_NOTES = [
  523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 0,
  440.0, 0, 523.25, 659.25, 587.33, 0, 0, 0,
  349.23, 0, 440.0, 523.25, 493.88, 0, 440.0, 0,
  392.0, 440.0, 493.88, 587.33, 523.25, 0, 0, 0,
];

const BASS_NOTES = [
  130.81, 0, 0, 0, 196.0, 0, 0, 0,
  110.0, 0, 0, 0, 164.81, 0, 0, 0,
  174.61, 0, 0, 0, 130.81, 0, 0, 0,
  196.0, 0, 0, 0, 146.83, 0, 196.0, 0,
];

const CHORD_ROOTS: Record<number, number[]> = {
  0: [261.63, 329.63, 392.0],  // C major
  8: [220.0, 261.63, 329.63],  // A minor
  16: [174.61, 220.0, 261.63], // F major
  24: [196.0, 246.94, 293.66], // G major
};

class SoundService {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmRunning = false;
  private voiceDucked = false;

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
      this.bgmGain.gain.value = this.bgmEnabled ? 0.2 : 0;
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
    if (this.bgmEnabled && this.inGame && !this.bgmRunning) {
      this.startBgmLoop();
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
  }

  setBgmEnabled(on: boolean) {
    this.bgmEnabled = on;
    const ctx = this.ensureCtx();
    if (!ctx || !this.bgmGain) return;

    const target = on ? (this.voiceDucked ? 0.045 : 0.2) : 0;
    this.bgmGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);

    if (on && this.inGame && !this.bgmRunning) {
      this.startBgmLoop();
    } else if (!on && this.bgmRunning) {
      this.stopBgmLoop();
    }
  }

  /**
   * Tự giảm nhỏ nhạc nền khi có người đang nói trên Voice Chat để nghe giọng rõ nét.
   */
  setVoiceDucking(isSomeoneSpeaking: boolean) {
    if (this.voiceDucked === isSomeoneSpeaking) return;
    this.voiceDucked = isSomeoneSpeaking;
    if (!this.ctx || !this.bgmGain || !this.bgmEnabled) return;
    const target = isSomeoneSpeaking ? 0.045 : 0.2;
    this.bgmGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  private startBgmLoop() {
    if (this.bgmRunning) return;
    this.bgmRunning = true;
    const stepMs = 265; // ~113 BPM 8th-note groove

    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
      const step = this.bgmStep % MELODY_NOTES.length;
      const now = this.ctx.currentTime;

      // 1. Giai điệu marimba ấm áp
      const melody = MELODY_NOTES[step];
      if (melody > 0) {
        this.playBgmVoice(melody, now, 0.22, 'sine', 0.24);
        this.playBgmVoice(melody * 2, now, 0.1, 'sine', 0.05);
      }

      // 2. Bass nhẹ tạo nhịp
      const bass = BASS_NOTES[step];
      if (bass > 0) {
        this.playBgmVoice(bass, now, 0.32, 'triangle', 0.22);
      }

      // 3. Hợp âm nền mềm ở đầu mỗi ô nhịp
      const chord = CHORD_ROOTS[step];
      if (chord) {
        for (const freq of chord) {
          this.playBgmVoice(freq, now, 1.5, 'sine', 0.065);
        }
      }

      this.bgmStep++;
    }, stepMs);
  }

  private stopBgmLoop() {
    this.bgmRunning = false;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private playBgmVoice(freq: number, startTime: number, duration: number, type: OscillatorType, volume: number) {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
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

  private speakViaOnlineTts(text: string) {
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
      void audio.play().catch(() => {});
    } catch {
      // bỏ qua
    }
  }

  /**
   * Đọc giọng Tiếng Việt. Nếu máy không có giọng vi-VN (vd Chrome/Windows chưa cài)
   * thì dùng TTS online tiếng Việt, không để trình duyệt đọc bằng giọng Anh.
   */
  speakVietnamese(text: string, mood: 'lucky' | 'unlucky' | 'neutral' = 'neutral') {
    if (!this.voiceAnnouncerEnabled || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) {
      this.speakViaOnlineTts(text);
      return;
    }
    try {
      const synth = window.speechSynthesis;
      this.loadVoices();
      if (!this.viVoice) {
        // Máy KHÔNG có giọng tiếng Việt (hoặc danh sách giọng chưa nạp xong):
        // đọc bằng giọng Việt online, tuyệt đối không để máy đọc bằng giọng Anh.
        this.speakViaOnlineTts(text);
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'vi-VN';
      utter.voice = this.viVoice;
      const speed = SoundService.SPEECH_SPEED;
      utter.rate = mood === 'lucky' ? speed * 1.05 : mood === 'unlucky' ? speed * 0.95 : speed;
      utter.pitch = mood === 'lucky' ? 1.1 : mood === 'unlucky' ? 0.92 : 1.0;
      utter.volume = 0.95;
      if (synth.speaking || synth.pending) {
        synth.cancel();
        // Chrome Android hay "nuốt" câu nói nếu speak() ngay sau cancel()
        window.setTimeout(() => synth.speak(utter), 80);
      } else {
        synth.resume();
        synth.speak(utter);
      }
    } catch {
      this.speakViaOnlineTts(text);
    }
  }
}

export const soundService = new SoundService();
