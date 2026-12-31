import type {
  AiDifficulty,
  ClientToServerMessage,
  MatchFormat,
  MatchState,
  PlayerInput,
  RoomSummary,
  ServerToClientMessage,
  SimEvent,
  Team,
} from '../../shared/protocol.ts';

export interface NetCallbacks {
  onStatus: (connected: boolean, pingMs: number) => void;
  onRoomJoined: (room: RoomSummary, clientId: string, state?: MatchState) => void;
  onRoomUpdated: (room: RoomSummary) => void;
  onRoomLeft: () => void;
  onError: (msg: string) => void;
  onState: (state: MatchState) => void;
  onEvents: (events: SimEvent[]) => void;
}

export class FootballNetClient {
  private ws: WebSocket | null = null;
  private cb: NetCallbacks;
  private clientId: string | null = null;
  private token: string | null = null;
  private roomCode: string | null = null;
  private pingMs = 0;
  private pingTimer = 0;
  private reconnectTimer = 0;
  private intentionalClose = false;
  private lastName = 'Player';

  constructor(cb: NetCallbacks) {
    this.cb = cb;
  }

  public getClientId(): string | null {
    return this.clientId;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionalClose = false;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.cb.onStatus(true, this.pingMs);
      this.startPing();
      // Auto-rejoin room after transient drop
      if (this.roomCode && this.token) {
        this.send({ type: 'room:join', code: this.roomCode, token: this.token, name: this.lastName });
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
        this.handleMessage(msg);
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onclose = () => {
      this.stopPing();
      this.cb.onStatus(false, this.pingMs);
      this.ws = null;
      if (!this.intentionalClose) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.stopPing();
    window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.roomCode = null;
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.isConnected()) {
        this.send({ type: 'ping', ts: performance.now() });
      }
    }, 3000);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = 0;
    }
  }

  private handleMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'welcome':
        if (msg.clientId) this.clientId = msg.clientId;
        if (msg.token) this.token = msg.token;
        break;
      case 'pong':
        if (typeof msg.ts === 'number') {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
          this.cb.onStatus(true, this.pingMs);
        }
        break;
      case 'room:joined':
        if (msg.room) {
          this.roomCode = msg.room.code;
          if (msg.clientId) this.clientId = msg.clientId;
          this.cb.onRoomJoined(msg.room, this.clientId ?? '', msg.state);
        }
        break;
      case 'room:updated':
        if (msg.room) {
          this.roomCode = msg.room.code;
          this.cb.onRoomUpdated(msg.room);
        }
        break;
      case 'room:left':
        this.roomCode = null;
        this.cb.onRoomLeft();
        break;
      case 'room:error':
        if (msg.error) this.cb.onError(msg.error);
        break;
      case 'state':
        if (msg.state) this.cb.onState(msg.state);
        break;
      case 'events':
        if (msg.events) this.cb.onEvents(msg.events);
        break;
    }
  }

  private send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public createRoom(
    name: string,
    difficulty: AiDifficulty,
    matchDuration: number,
    format: MatchFormat,
  ): void {
    this.lastName = name;
    this.connect();
    this.sendWhenReady({ type: 'room:create', name, difficulty, matchDuration, format });
  }

  public joinRoom(code: string, name: string): void {
    this.lastName = name;
    this.connect();
    this.sendWhenReady({ type: 'room:join', code, name });
  }

  public quickMatch(name: string, format?: MatchFormat): void {
    this.lastName = name;
    this.connect();
    this.sendWhenReady({ type: 'room:quick', name, format });
  }

  private sendWhenReady(msg: ClientToServerMessage, attempts = 0): void {
    if (this.isConnected()) {
      this.send(msg);
      return;
    }
    if (attempts > 25) {
      this.cb.onError('Could not connect to multiplayer server.');
      return;
    }
    window.setTimeout(() => this.sendWhenReady(msg, attempts + 1), 120);
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
    this.roomCode = null;
  }

  public switchTeam(team?: Team): void {
    this.send({ type: 'room:switch_team', team });
  }

  public switchSlot(): void {
    this.send({ type: 'room:switch_slot' });
  }

  public startMatch(): void {
    this.send({ type: 'room:start' });
  }

  public rematch(): void {
    this.send({ type: 'room:rematch' });
  }

  public updateSettings(
    difficulty: AiDifficulty,
    matchDuration: number,
    format?: MatchFormat,
  ): void {
    this.send({ type: 'room:settings', difficulty, matchDuration, format });
  }

  public sendInput(input: PlayerInput): void {
    this.send({ type: 'input', input });
  }
}
