import { gameClient } from './signalrClient';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  pendingIce: RTCIceCandidateInit[];
  analyser?: AnalyserNode;
  mutedByMe: boolean;
}

class VoiceChatService {
  private localStream: MediaStream | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private audioCtx: AudioContext | null = null;
  private peers = new Map<string, PeerEntry>();
  private myPlayerId: string | null = null;
  private joined = false;
  private micMuted = false;
  private deafened = false;
  private meterTimer: number | null = null;

  public onSpeakingChange?: (speakingIds: Record<string, boolean>) => void;
  public onVoiceStateChange?: (state: {
    joined: boolean;
    micMuted: boolean;
    deafened: boolean;
    hasMicPermission: boolean;
    peerIds: string[];
    mutedPeers: Record<string, boolean>;
  }) => void;
  public onWarning?: (msg: string) => void;

  bindSignaling() {
    gameClient.onVoicePeerJoined = (peerId) => {
      if (!this.joined) return;
      // Người mới vào sẽ gửi offer tới mình, ta chỉ cần cập nhật danh sách peer
      this.emitState();
      void peerId;
    };

    gameClient.onVoicePeerLeft = (peerId) => {
      this.closePeer(peerId);
      this.emitState();
    };

    gameClient.onVoiceSignal = ({ fromPlayerId, signalType, payloadJson }) => {
      if (!this.joined) return;
      void this.handleSignal(fromPlayerId, signalType, payloadJson);
    };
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

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.muted = this.deafened;
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);

    const entry: PeerEntry = {
      pc,
      audioEl,
      pendingIce: [],
      mutedByMe: false,
    };

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => pc.addTrack(track, this.localStream!));
    } else {
      // Chế độ chỉ nghe vẫn nhận được audio track từ đối phương
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        void gameClient.sendVoiceSignal(peerId, 'ice', JSON.stringify(ev.candidate.toJSON()));
      }
    };

    pc.ontrack = (ev) => {
      const [remoteStream] = ev.streams;
      if (remoteStream) {
        audioEl.srcObject = remoteStream;
        void audioEl.play().catch(() => {
          // Safari có thể yêu cầu chạm lần nữa nếu bị chặn autoplay
        });
        entry.analyser = this.createAnalyser(remoteStream);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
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
      await entry.pc.setRemoteDescription(new RTCSessionDescription(payload));
      await this.flushPendingIce(entry);
      const answer = await entry.pc.createAnswer();
      await entry.pc.setLocalDescription(answer);
      await gameClient.sendVoiceSignal(fromPlayerId, 'answer', JSON.stringify(answer));
    } else if (signalType === 'answer') {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(payload));
      await this.flushPendingIce(entry);
    } else if (signalType === 'ice') {
      if (entry.pc.remoteDescription) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(payload));
      } else {
        entry.pendingIce.push(payload);
      }
    }
  }

  private async flushPendingIce(entry: PeerEntry) {
    while (entry.pendingIce.length > 0) {
      const cand = entry.pendingIce.shift()!;
      await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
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
    for (const [id, entry] of this.peers.entries()) {
      mutedPeers[id] = entry.mutedByMe;
    }
    this.onVoiceStateChange?.({
      joined: this.joined,
      micMuted: this.micMuted,
      deafened: this.deafened,
      hasMicPermission: this.localStream !== null,
      peerIds: Array.from(this.peers.keys()),
      mutedPeers,
    });
  }
}

export const voiceService = new VoiceChatService();
