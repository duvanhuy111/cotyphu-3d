import * as signalR from '@microsoft/signalr';
import type { GameEvent, GameStateDto, HouseRules, JoinRoomResponse } from '../types/game';

/** Người khác xin đổi nhân vật với mình */
export interface CharacterSwapRequest {
  fromPlayerId: string;
  fromName: string;
  fromCharacter: string;
  toCharacter: string;
}

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:5000';

class SignalRGameClient {
  private connection: signalR.HubConnection | null = null;

  public onStateUpdated?: (state: GameStateDto) => void;
  public onEvents?: (events: GameEvent[]) => void;
  public onError?: (message: string) => void;
  public onEmoji?: (payload: { playerId: string; emoji: string }) => void;
  public onConnectionChange?: (connected: boolean) => void;
  public onReconnected?: () => void;
  public onKicked?: (message: string) => void;
  public onCharacterSwapRequested?: (req: CharacterSwapRequest) => void;
  public onCharacterSwapResult?: (res: { accepted: boolean; byName: string }) => void;

  // Voice signaling callbacks
  public onVoicePeerJoined?: (playerId: string) => void;
  public onVoicePeerLeft?: (playerId: string) => void;
  public onVoiceSignal?: (payload: { fromPlayerId: string; signalType: string; payloadJson: string }) => void;
  public onVoiceMuteUpdated?: (payload: { playerId: string; isMuted: boolean }) => void;

  async ensureConnected(): Promise<signalR.HubConnection> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected) {
      return this.connection;
    }

    if (!this.connection) {
      this.connection = new signalR.HubConnectionBuilder()
        .withUrl(`${SERVER_URL}/hubs/game`)
        .withAutomaticReconnect([0, 1000, 2000, 5000, 10000])
        .configureLogging(signalR.LogLevel.Warning)
        .build();

      this.connection.on('GameStateUpdated', (state: GameStateDto) => this.onStateUpdated?.(state));
      this.connection.on('GameEventOccurred', (events: GameEvent[]) => this.onEvents?.(events));
      this.connection.on('GameError', (msg: string) => this.onError?.(msg));
      this.connection.on('Kicked', (msg: string) => this.onKicked?.(msg));
      this.connection.on('CharacterSwapRequested', (req: CharacterSwapRequest) => this.onCharacterSwapRequested?.(req));
      this.connection.on('CharacterSwapResult', (res: { accepted: boolean; byName: string }) =>
        this.onCharacterSwapResult?.(res)
      );
      this.connection.on('EmojiReceived', (p: { playerId: string; emoji: string }) => this.onEmoji?.(p));
      this.connection.on('VoicePeerJoined', (id: string) => this.onVoicePeerJoined?.(id));
      this.connection.on('VoicePeerLeft', (id: string) => this.onVoicePeerLeft?.(id));
      this.connection.on('VoiceSignalReceived', (p: { fromPlayerId: string; signalType: string; payloadJson: string }) =>
        this.onVoiceSignal?.(p)
      );
      this.connection.on('VoiceMuteUpdated', (p: { playerId: string; isMuted: boolean }) =>
        this.onVoiceMuteUpdated?.(p)
      );

      this.connection.onreconnecting(() => this.onConnectionChange?.(false));
      this.connection.onreconnected(() => {
        this.onConnectionChange?.(true);
        this.onReconnected?.();
      });
      this.connection.onclose(() => this.onConnectionChange?.(false));
    }

    if (this.connection.state === signalR.HubConnectionState.Disconnected) {
      await this.connection.start();
      this.onConnectionChange?.(true);
    }
    return this.connection;
  }

  async createRoom(playerName: string, avatar = 'avatar1'): Promise<JoinRoomResponse> {
    const conn = await this.ensureConnected();
    return conn.invoke('CreateRoom', playerName, avatar);
  }

  async joinRoom(roomCode: string, playerName: string, avatar = 'avatar2', sessionId?: string | null): Promise<JoinRoomResponse> {
    const conn = await this.ensureConnected();
    return conn.invoke('JoinRoom', roomCode, playerName, avatar, sessionId ?? null);
  }

  async invoke(method: string, ...args: unknown[]): Promise<void> {
    const conn = await this.ensureConnected();
    await conn.invoke(method, ...args);
  }

  updateSettings(rules: HouseRules) {
    return this.invoke('UpdateSettings', rules);
  }

  async joinVoice(): Promise<string[]> {
    const conn = await this.ensureConnected();
    return conn.invoke('JoinVoice');
  }

  leaveVoice() {
    return this.invoke('LeaveVoice');
  }

  sendVoiceSignal(targetPlayerId: string, signalType: string, payloadJson: string) {
    return this.invoke('SendVoiceSignal', targetPlayerId, signalType, payloadJson);
  }

  setVoiceMuted(isMuted: boolean) {
    return this.invoke('SetVoiceMuted', isMuted);
  }
}

export const gameClient = new SignalRGameClient();
