export type Team = 'home' | 'away';
export type PlayerRole = 'striker' | 'midfielder' | 'keeper';
export type MatchPhase = 'lobby' | 'kickoff' | 'playing' | 'goal' | 'shootout' | 'fulltime';
export type ShootoutOutcome = 'goal' | 'saved' | 'miss';
export type ShootoutSubPhase = 'aim' | 'flight' | 'result';
export type AiDifficulty = 'casual' | 'pro' | 'elite';
export type GameMode = 'ai' | 'local2p' | 'online' | 'practice' | 'attract';
export type MatchFormat = '1v1' | '2v2' | '3v3';
export type LightingPreset = 'dusk' | 'day' | 'night';
export type CameraPreset = 'broadcast' | 'pro' | 'tactical';

export interface PlayerInput {
  moveX: number; // -1..1
  moveZ: number; // -1..1
  sprint: boolean;
  shootHeld: boolean;
  shootRelease?: number; // 0..1 when released
  passPressed: boolean;
  lobPressed: boolean;
  tacklePressed: boolean;
  curl: number; // -1 left curl, +1 right curl
}

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  // Angular velocity in rad/s (x: pitch/topspin along X-axis, y: sidespin/curve, z: roll/topspin along Z-axis)
  wx: number;
  wy: number;
  wz: number;
  // Orientation quaternion
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  lastTouchTeam: Team | null;
  lastTouchPlayerId: string | null;
  lastShotSpeed: number; // m/s
  lastShotCurl: number; // rad/s |wy|
}

export interface PlayerState {
  id: string;
  slotIndex: number; // 0..5 (0-2 home, 3-5 away)
  team: Team;
  role: PlayerRole;
  number: number;
  name: string;
  isBot: boolean;
  active: boolean;
  controllerId: string | null; // WebSocket clientId or 'local1'/'local2'
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number; // radians; 0 faces +X, PI/2 faces -Z (wait: we use atan2(-vz, vx) or standard atan2(vx, vz))
  stamina: number; // 0..1
  charge: number; // 0..1 shot charge while holding shoot
  kickTimer: number; // >0 playing kick animation
  tackleTimer: number; // >0 sliding tackle
  tackleCooldown: number;
  diveTimer: number; // >0 keeper dive
  diveDir: number; // -1 left, +1 right (along Z)
  stunTimer: number;
  touchCooldown: number;
  runPhase: number;
  skinTone: number; // 0..3
  hairColor: number; // 0..3
}

export interface MatchStats {
  homeShots: number;
  awayShots: number;
  homeOnTarget: number;
  awayOnTarget: number;
  homeSaves: number;
  awaySaves: number;
  homePossessionTicks: number;
  awayPossessionTicks: number;
  topShotSpeedKmh: number;
}

export interface ShootoutState {
  kickingTeam: Team;
  homeKicks: ShootoutOutcome[];
  awayKicks: ShootoutOutcome[];
  homeScore: number;
  awayScore: number;
  round: number;
  subPhase: ShootoutSubPhase;
  timer: number;
  lastOutcome: ShootoutOutcome | null;
  aimZ: number;
  aimY: number;
  winner: Team | null;
}

export interface GoalEventInfo {
  team: Team;
  scorerName: string;
  scorerNumber: number;
  speedKmh: number;
  curlDeg: number;
}

export interface SimEvent {
  type:
    | 'kick'
    | 'pass'
    | 'lob'
    | 'bounce'
    | 'post'
    | 'net'
    | 'tackle'
    | 'save'
    | 'goal'
    | 'kickoff'
    | 'whistle'
    | 'fulltime'
    | 'wall';
  x: number;
  y: number;
  z: number;
  intensity: number; // 0..1
  team?: Team;
}

export interface MatchState {
  tick: number;
  phase: MatchPhase;
  phaseTimer: number;
  timeRemaining: number; // seconds
  matchDuration: number;
  homeScore: number;
  awayScore: number;
  kickoffTeam: Team;
  ball: BallState;
  players: PlayerState[];
  stats: MatchStats;
  lastGoal: GoalEventInfo | null;
  shootout: ShootoutState | null;
  mode: GameMode;
  format: MatchFormat;
  difficulty: AiDifficulty;
  allowDraw?: boolean;
}

export interface RoomMemberInfo {
  clientId: string;
  name: string;
  team: Team;
  slotIndex: number;
  connected: boolean;
}

export interface RoomSummary {
  code: string;
  hostId: string;
  members: RoomMemberInfo[];
  phase: MatchPhase;
  homeScore: number;
  awayScore: number;
  timeRemaining: number;
  matchDuration: number;
  maxPlayers: number;
  format: MatchFormat;
  aiFill: boolean;
  difficulty: AiDifficulty;
}

export interface ClientToServerMessage {
  type:
    | 'room:create'
    | 'room:join'
    | 'room:quick'
    | 'room:leave'
    | 'room:switch_team'
    | 'room:start'
    | 'room:rematch'
    | 'room:switch_slot'
    | 'room:settings'
    | 'input'
    | 'ping';
  code?: string;
  name?: string;
  token?: string;
  team?: Team;
  format?: MatchFormat;
  aiFill?: boolean;
  matchDuration?: number;
  difficulty?: AiDifficulty;
  input?: PlayerInput;
  ts?: number;
}

export interface ServerToClientMessage {
  type:
    | 'welcome'
    | 'room:joined'
    | 'room:updated'
    | 'room:left'
    | 'room:error'
    | 'state'
    | 'events'
    | 'pong';
  clientId?: string;
  token?: string;
  room?: RoomSummary;
  state?: MatchState;
  events?: SimEvent[];
  error?: string;
  ts?: number;
}
