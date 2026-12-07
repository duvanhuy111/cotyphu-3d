import { gameClient } from './signalrClient';

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  // STUN miễn phí (nối trực tiếp nhanh khi cùng mạng / NAT mở)
  { urls: 'stun:stun.relay.metered.ca:80' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  // TURN Metered Global (xuyên 4G/5G & Wi-Fi khác mạng ở Việt Nam)
  {
    urls: [
      'turn:global.relay.metered.ca:80',
      'turn:global.relay.metered.ca:80?transport=tcp',
      'turn:global.relay.metered.ca:443',
      'turns:global.relay.metered.ca:443?transport=tcp',
    ],
    username: import.meta.env.VITE_TURN_USER ?? 'openrelayproject',
    credential: import.meta.env.VITE_TURN_PASS ?? 'openrelayproject',
  },
];

async function resolveRtcConfig(): Promise<RTCConfiguration> {
  const turnApiUrl = import.meta.env.VITE_TURN_API_URL as string | undefined;
  if (turnApiUrl) {
    try {
      const resp = await fetch(turnApiUrl);
      if (resp.ok) {
        const servers = (await resp.json()) as RTCIceServer[];
        if (Array.isArray(servers) && servers.length > 0) {
          return { iceServers: [...DEFAULT_ICE_SERVERS.slice(0, 3), ...servers], iceCandidatePoolSize: 4 };
        }
      }
    } catch {
      // Fallback sang danh sách mặc định
    }
  }
  return { iceServers: DEFAULT_ICE_SERVERS, iceCandidatePoolSize: 4 };
}

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  pendingIce: RTCIceCandidateInit[];
  analyser?: AnalyserNode;
  mutedByMe: boolean;
  connected: boolean;
}

class VoiceChatService {
  private localStream: MediaStream | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private audioCtx: AudioContext | null = null;
  private rtcConfig: RTCConfiguration = { iceServers: DEFAULT_ICE_SERVERS, iceCandidatePoolSize: 4 };
  private peers = new Map<string, PeerEntry>();
  private myPlayerId: string | null = null;
  private joined = false;
  private micMuted = false;
  private deafened = false;
  private meterTimer: number | null = null;
  private unlockBound = false;

  public onSpeakingChange?: (speakingIds: Record<string, boolean>) => void;
  public onVoiceStateChange?: (state: {
    joined: boolean;
    micMuted: boolean;
    deafened: boolean;
    hasMicPermission: boolean;
    peerIds: string[];
    connectedPeerIds: string[];
    mutedPeers: Record<string, boolean>;
  }) => void;
  public onWarning?: (msg: string) => void;

  bindSignaling() {
    gameClient.onVoicePeerJoined = () => {
      if (!this.joined) return;
      this.emitState();
    };

    gameClient.onVoicePeerLeft = (peerId) => {
      this.closePeer(peerId);
      this.emitState();
    };

    gameClient.onVoiceSignal = ({ fromPlayerId, signalType, payloadJson }) => {
      if (!this.joined) return;
      void this.handleSignal(fromPlayerId, signalType, payloadJson);
    };

    // Tự động mở khóa phát tiếng cho tất cả thẻ <audio> trên iPhone Safari / Android Chrome sau mỗi cú chạm
    if (!this.unlockBound) {
      this.unlockBound = true;
      window.addEventListener(
        'pointerdown',
        () => {
          if (this.audioCtx?.state === 'suspended') {
            void this.audioCtx.resume();
          }
          for (const entry of this.peers.values()) {
            if (entry.audioEl.srcObject && entry.audioEl.paused) {
              void entry.audioEl.play().catch(() => {});
            }
          }
        },
        { passive: true }
      );
    }
  }

  async join(myPlayerId: string): Promise<boolean> {
    if (this.joined) return true;
    this.myPlayerId = myPlayerId;

    // Khởi tạo AudioContext ngay trong click gesture (bắt buộc cho iPhone Safari)
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    // Xin quyền Micro (nếu bị từ chối vẫn cho vào chế độ nghe)
    let hasMic = false;
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      hasMic = true;
      this.micMuted = false;
      this.localAnalyser = this.createAnalyser(this.localStream) ?? null;
    } catch {
      this.localStream = null;
      this.micMuted = true;
      this.onWarning?.('Không truy cập được Micro — bạn vẫn có thể nghe bạn bè nói chuyện.');
    }

    this.joined = true;
    this.deafened = false;
    this.rtcConfig = await resolveRtcConfig();

    const existingPeers = await gameClient.joinVoice();
    await gameClient.setVoiceMuted(this.micMuted);

    // Chủ động tạo Offer tới tất cả người đang ở trong kênh voice
    for (const peerId of existingPeers) {
      await this.createOfferTo(peerId);
    }

    this.startSpeakingMeter();
    this.emitState();
    return hasMic;
  }

  async leave() {
    if (!this.joined) return;
    this.joined = false;

    if (this.meterTimer !== null) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = null;
    }

    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.localAnalyser = null;

    try {
      await gameClient.leaveVoice();
    } catch {
      // ignore if disconnected
    }

    this.onSpeakingChange?.({});
    this.emitState();
  }

  async toggleMic() {
    if (!this.joined) return;
    if (!this.localStream) {
      this.onWarning?.('Trình duyệt chưa cấp quyền Micro.');
      return;
    }
    this.micMuted = !this.micMuted;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = !this.micMuted;
    });
    await gameClient.setVoiceMuted(this.micMuted);
    this.emitState();
  }

  toggleDeafen() {
    if (!this.joined) return;
    this.deafened = !this.deafened;
    for (const entry of this.peers.values()) {
      entry.audioEl.muted = this.deafened || entry.mutedByMe;
    }
    this.emitState();
  }

  toggleMutePeer(peerId: string) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    entry.mutedByMe = !entry.mutedByMe;
    entry.audioEl.muted = this.deafened || entry.mutedByMe;
    this.emitState();
  }

  // ----------------- WebRTC nội bộ -----------------

  private getOrCreatePeer(peerId: string): PeerEntry {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(this.rtcConfig);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.volume = 1.0;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.setAttribute('webkit-playsinline', 'true');
    audioEl.muted = this.deafened;
    // Không dùng display:none vì Safari iOS có thể tạm dừng phát âm thanh
    audioEl.style.position = 'fixed';
    audioEl.style.width = '1px';
    audioEl.style.height = '1px';
    audioEl.style.opacity = '0';
    audioEl.style.pointerEvents = 'none';
    document.body.appendChild(audioEl);

    const entry: PeerEntry = {
      pc,
      audioEl,
      pendingIce: [],
      mutedByMe: false,
      connected: false,
    };

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => pc.addTrack(track, this.localStream!));
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        void gameClient.sendVoiceSignal(peerId, 'ice', JSON.stringify(ev.candidate.toJSON()));
      }
    };

    pc.ontrack = (ev) => {
      // Hỗ trợ cả trình duyệt không đính kèm ev.streams[0]
      const remoteStream = ev.streams?.[0] ?? new MediaStream([ev.track]);
      audioEl.srcObject = remoteStream;
      audioEl.muted = this.deafened || entry.mutedByMe;
      void audioEl.play().catch(() => {
        this.onWarning?.('Chạm nhẹ vào màn hình 1 lần để bật loa nghe bạn bè nói nhé!');
      });
      // QUAN TRỌNG cho iPhone Safari: clone track riêng cho Analyser để không làm tắt loa thẻ <audio>!
      try {
        const meterStream = new MediaStream([ev.track.clone()]);
        entry.analyser = this.createAnalyser(meterStream);
      } catch {
        entry.analyser = undefined;
      }
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      entry.connected = st === 'connected' || st === 'completed';
      this.emitState();
      if (st === 'failed') {
        // Thử khởi động lại ICE 1 lần để bám qua TURN relay
        pc.restartIce();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        entry.connected = true;
        this.emitState();
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerId);
        this.emitState();
      }
    };

    this.peers.set(peerId, entry);
    this.emitState();
    return entry;
  }

  private async createOfferTo(peerId: string) {
    const entry = this.getOrCreatePeer(peerId);
    const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
    await entry.pc.setLocalDescription(offer);
    await gameClient.sendVoiceSignal(peerId, 'offer', JSON.stringify(offer));
  }

  private async handleSignal(fromPlayerId: string, signalType: string, payloadJson: string) {
    const entry = this.getOrCreatePeer(fromPlayerId);
    const payload = JSON.parse(payloadJson);

    if (signalType === 'offer') {
      // Xử lý nếu 2 máy cùng gửi offer 1 lúc (tránh glare)
      if (entry.pc.signalingState !== 'stable') {
        await entry.pc.setLocalDescription({ type: 'rollback' });
      }
      await entry.pc.setRemoteDescription(new RTCSessionDescription(payload));
      await this.flushPendingIce(entry);
      const answer = await entry.pc.createAnswer();
      await entry.pc.setLocalDescription(answer);
      await gameClient.sendVoiceSignal(fromPlayerId, 'answer', JSON.stringify(answer));
    } else if (signalType === 'answer') {
      if (entry.pc.signalingState === 'have-local-offer') {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(payload));
        await this.flushPendingIce(entry);
      }
    } else if (signalType === 'ice') {
      if (entry.pc.remoteDescription) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(payload)).catch(() => {});
      } else {
        entry.pendingIce.push(payload);
      }
    }
  }

  private async flushPendingIce(entry: PeerEntry) {
    while (entry.pendingIce.length > 0) {
      const cand = entry.pendingIce.shift()!;
      await entry.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
    }
  }

  private closePeer(peerId: string) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    entry.pc.close();
    entry.audioEl.srcObject = null;
    entry.audioEl.remove();
    this.peers.delete(peerId);
  }

  private createAnalyser(stream: MediaStream): AnalyserNode | undefined {
    if (!this.audioCtx) return undefined;
    try {
      const src = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      return analyser;
    } catch {
      return undefined;
    }
  }

  private startSpeakingMeter() {
    if (this.meterTimer !== null) window.clearInterval(this.meterTimer);
    const buf = new Uint8Array(128);

    const measure = (analyser?: AnalyserNode) => {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / buf.length);
    };

    this.meterTimer = window.setInterval(() => {
      const speaking: Record<string, boolean> = {};
      if (this.myPlayerId && !this.micMuted && this.localAnalyser) {
        speaking[this.myPlayerId] = measure(this.localAnalyser) > 0.03;
      }
      for (const [peerId, entry] of this.peers.entries()) {
        if (!this.deafened && !entry.mutedByMe && entry.analyser) {
          speaking[peerId] = measure(entry.analyser) > 0.03;
        }
      }
      this.onSpeakingChange?.(speaking);
    }, 120);
  }

  private emitState() {
    const mutedPeers: Record<string, boolean> = {};
    const connectedPeerIds: string[] = [];
    for (const [id, entry] of this.peers.entries()) {
      mutedPeers[id] = entry.mutedByMe;
      if (entry.connected) connectedPeerIds.push(id);
    }
    this.onVoiceStateChange?.({
      joined: this.joined,
      micMuted: this.micMuted,
      deafened: this.deafened,
      hasMicPermission: this.localStream !== null,
      peerIds: Array.from(this.peers.keys()),
      connectedPeerIds,
      mutedPeers,
    });
  }
}

export const voiceService = new VoiceChatService();
