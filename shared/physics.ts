import type {
  AiDifficulty,
  BallState,
  GameMode,
  MatchFormat,
  MatchState,
  PlayerInput,
  PlayerRole,
  PlayerState,
  ShootoutOutcome,
  ShootoutState,
  SimEvent,
  Team,
} from './protocol.ts';

// Pitch geometry in meters (Three.js Y-up, X = length, Z = width)
export const PITCH_HALF_LENGTH = 22.0; // 44m total length (2v2 / 3v3)
export const PITCH_HALF_WIDTH = 14.0; // 28m total width (2v2 / 3v3)
export const SMALL_PITCH_HALF_LENGTH = 10.5; // 21m total length (tight compact 1v1 arena)
export const SMALL_PITCH_HALF_WIDTH = 7.0; // 14m total width (tight compact 1v1 arena)
export const GOAL_HALF_WIDTH = 3.75; // 7.5m wide goal
export const GOAL_HEIGHT = 2.65;
export const GOAL_DEPTH = 2.4;
export const POST_RADIUS = 0.09;
export const BALL_RADIUS = 0.24;
export const PLAYER_RADIUS = 0.44;
export const PLAYER_HEIGHT = 1.82;
export const KEEPER_REACH_Y = 2.35;

export function getPitchDims(format: MatchFormat): { halfLength: number; halfWidth: number } {
  if (format === '1v1') {
    return { halfLength: SMALL_PITCH_HALF_LENGTH, halfWidth: SMALL_PITCH_HALF_WIDTH };
  }
  return { halfLength: PITCH_HALF_LENGTH, halfWidth: PITCH_HALF_WIDTH };
}

export function getPenaltyPositions(format: MatchFormat): { spotX: number; keeperX: number } {
  const { halfLength } = getPitchDims(format);
  if (format === '1v1') {
    return { spotX: halfLength - 6.5, keeperX: halfLength - 0.85 };
  }
  return { spotX: 12.2, keeperX: 21.15 };
}

// Physics constants
export const FIXED_DT = 1 / 60;
export const GRAVITY = 9.81;
export const AIR_DRAG_QUAD = 0.015;
export const AIR_DRAG_LINEAR = 0.14;
export const MAGNUS_STRENGTH = 0.025; // strong authentic curl on spinning shots
export const TURF_RESTITUTION = 0.65;
export const TURF_ROLL_FRICTION = 1.15;
export const WALL_RESTITUTION = 0.68;
export const POST_RESTITUTION = 0.82;
export const SPIN_DAMP_AIR = 0.22;
export const SPIN_DAMP_GROUND = 2.6;
export const DEFAULT_MATCH_DURATION = 180; // 3-minute crisp competitive matches

export function emptyInput(): PlayerInput {
  return {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    shootHeld: false,
    passPressed: false,
    lobPressed: false,
    tacklePressed: false,
    curl: 0,
  };
}

interface SpawnSlot {
  slotIndex: number;
  team: Team;
  role: PlayerRole;
  number: number;
  name: string;
  x: number;
  z: number;
  skinTone: number;
  hairColor: number;
}

export const FORMATION_SLOTS: SpawnSlot[] = [
  { slotIndex: 0, team: 'home', role: 'striker', number: 9, name: 'Vega', x: -4.2, z: 0.0, skinTone: 1, hairColor: 0 },
  { slotIndex: 1, team: 'home', role: 'midfielder', number: 8, name: 'Sora', x: -11.5, z: -4.8, skinTone: 2, hairColor: 1 },
  { slotIndex: 2, team: 'home', role: 'keeper', number: 1, name: 'Kovacs', x: -20.5, z: 0.0, skinTone: 0, hairColor: 2 },
  { slotIndex: 3, team: 'away', role: 'striker', number: 10, name: 'Silva', x: 4.2, z: 0.0, skinTone: 2, hairColor: 0 },
  { slotIndex: 4, team: 'away', role: 'midfielder', number: 7, name: 'Lind', x: 11.5, z: 4.8, skinTone: 0, hairColor: 3 },
  { slotIndex: 5, team: 'away', role: 'keeper', number: 1, name: 'Mendes', x: 20.5, z: 0.0, skinTone: 3, hairColor: 0 },
];

export function createBallState(): BallState {
  return {
    x: 0,
    y: BALL_RADIUS,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    lastTouchTeam: null,
    lastTouchPlayerId: null,
    lastShotSpeed: 0,
    lastShotCurl: 0,
  };
}

export function getActiveSlotIndices(format: MatchFormat): number[] {
  if (format === '1v1') return [0, 2, 3, 5]; // 1 outfield player + 1 AI keeper per team
  return [0, 1, 2, 3, 4, 5]; // 2v2 and 3v3 both feature 2 outfield players + 1 AI keeper per team
}

export function getMaxPlayersForFormat(format: MatchFormat): number {
  if (format === '1v1') return 2;
  if (format === '2v2') return 4;
  return 6;
}

export function getTeamSlotIndices(format: MatchFormat, team: Team): number[] {
  if (format === '1v1') return team === 'home' ? [0] : [3];
  if (format === '2v2') return team === 'home' ? [0, 1] : [3, 4];
  return team === 'home' ? [0, 1, 2] : [3, 4, 5];
}

export function applyMatchFormat(state: MatchState, format: MatchFormat): void {
  state.format = format;
  const activeSet = new Set(getActiveSlotIndices(format));
  for (const p of state.players) {
    p.active = activeSet.has(p.slotIndex);
    if (!p.active) {
      p.isBot = true;
      p.controllerId = null;
      p.vx = 0;
      p.vz = 0;
      p.charge = 0;
    }
  }
}

export function createInitialMatchState(
  mode: GameMode,
  difficulty: AiDifficulty = 'pro',
  matchDuration: number = DEFAULT_MATCH_DURATION,
  format: MatchFormat = '3v3',
  allowDraw: boolean = false,
): MatchState {
  const activeSet = new Set(getActiveSlotIndices(format));
  const players: PlayerState[] = FORMATION_SLOTS.map((s) => ({
    id: `p_${s.slotIndex}`,
    slotIndex: s.slotIndex,
    team: s.team,
    role: s.role,
    number: s.number,
    name: s.name,
    active: activeSet.has(s.slotIndex),
    isBot: true,
    controllerId: null,
    x: s.x,
    y: 0,
    z: s.z,
    vx: 0,
    vz: 0,
    yaw: s.team === 'home' ? 0 : Math.PI,
    stamina: 1,
    charge: 0,
    kickTimer: 0,
    tackleTimer: 0,
    tackleCooldown: 0,
    diveTimer: 0,
    diveDir: 0,
    stunTimer: 0,
    touchCooldown: 0,
    runPhase: s.slotIndex * 0.7,
    skinTone: s.skinTone,
    hairColor: s.hairColor,
  }));

  if (mode === 'ai' || mode === 'practice') {
    players[0].isBot = false;
    players[0].controllerId = 'local1';
    players[0].name = 'You';
  } else if (mode === 'local2p') {
    players[0].isBot = false;
    players[0].controllerId = 'local1';
    players[0].name = 'P1';
    players[3].isBot = false;
    players[3].controllerId = 'local2';
    players[3].name = 'P2';
  }

  const state: MatchState = {
    tick: 0,
    phase: mode === 'online' ? 'lobby' : mode === 'practice' ? 'playing' : 'kickoff',
    phaseTimer: mode === 'online' ? 0 : mode === 'practice' ? 0 : 1.6,
    timeRemaining: matchDuration,
    matchDuration,
    homeScore: 0,
    awayScore: 0,
    kickoffTeam: 'home',
    ball: createBallState(),
    players,
    stats: {
      homeShots: 0,
      awayShots: 0,
      homeOnTarget: 0,
      awayOnTarget: 0,
      homeSaves: 0,
      awaySaves: 0,
      homePossessionTicks: 0,
      awayPossessionTicks: 0,
      topShotSpeedKmh: 0,
    },
    lastGoal: null,
    shootout: null,
    mode,
    format,
    difficulty,
    allowDraw,
  };

  resetPositionsForKickoff(state, 'home');
  return state;
}

export function resetPositionsForKickoff(state: MatchState, kickoffTeam: Team): void {
  state.kickoffTeam = kickoffTeam;
  state.ball = createBallState();
  const { halfLength } = getPitchDims(state.format);
  for (const p of state.players) {
    const slot = FORMATION_SLOTS[p.slotIndex];
    let sx = slot.x;
    let sz = slot.z;

    if (p.role === 'keeper') {
      sx = p.team === 'home' ? -(halfLength - 1.5) : halfLength - 1.5;
      sz = 0;
    } else if (state.format === '1v1') {
      if (p.team === kickoffTeam && p.role === 'striker') {
        sx = p.team === 'home' ? -1.5 : 1.5;
        sz = 0;
      } else if (p.team !== kickoffTeam && p.role === 'striker') {
        sx = p.team === 'home' ? -4.8 : 4.8;
        sz = 0;
      }
    } else if (state.format === '2v2') {
      if (p.role === 'striker') {
        if (p.team === kickoffTeam) {
          sx = p.team === 'home' ? -1.8 : 1.8;
          sz = 0;
        } else {
          sx = p.team === 'home' ? -6.4 : 6.4;
          sz = 0;
        }
      } else if (p.role === 'midfielder') {
        sx = p.team === 'home' ? -13.2 : 13.2;
        sz = p.team === 'home' ? -2.6 : 2.6;
      }
    } else {
      if (p.team === kickoffTeam && p.role === 'striker') {
        sx = p.team === 'home' ? -1.4 : 1.4;
        sz = 0;
      } else if (p.team !== kickoffTeam && p.role === 'striker') {
        sx = p.team === 'home' ? -5.8 : 5.8;
        sz = 0;
      }
    }

    p.x = sx;
    p.y = 0;
    p.z = sz;
    p.vx = 0;
    p.vz = 0;
    p.yaw = p.team === 'home' ? 0 : Math.PI;
    p.charge = 0;
    p.kickTimer = 0;
    p.tackleTimer = 0;
    p.tackleCooldown = 0;
    p.diveTimer = 0;
    p.stunTimer = 0;
    p.touchCooldown = 0;
    p.stamina = Math.min(1, p.stamina + 0.45);
  }
}

export function resetMatch(state: MatchState): void {
  state.tick = 0;
  state.homeScore = 0;
  state.awayScore = 0;
  state.timeRemaining = state.matchDuration;
  state.lastGoal = null;
  state.shootout = null;
  state.stats = {
    homeShots: 0,
    awayShots: 0,
    homeOnTarget: 0,
    awayOnTarget: 0,
    homeSaves: 0,
    awaySaves: 0,
    homePossessionTicks: 0,
    awayPossessionTicks: 0,
    topShotSpeedKmh: 0,
  };
  for (const p of state.players) {
    p.stamina = 1;
  }
  resetPositionsForKickoff(state, 'home');
  state.phase = state.mode === 'practice' ? 'playing' : 'kickoff';
  state.phaseTimer = state.mode === 'practice' ? 0 : 1.5;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function integrateQuaternion(b: BallState, dt: number): void {
  const wx = b.wx;
  const wy = b.wy;
  const wz = b.wz;
  const speed = Math.sqrt(wx * wx + wy * wy + wz * wz);
  if (speed < 1e-4) return;
  const halfAngle = 0.5 * speed * dt;
  const s = Math.sin(halfAngle) / speed;
  const dqx = wx * s;
  const dqy = wy * s;
  const dqz = wz * s;
  const dqw = Math.cos(halfAngle);

  // q' = dq * q
  const nqx = dqw * b.qx + dqx * b.qw + dqy * b.qz - dqz * b.qy;
  const nqy = dqw * b.qy - dqx * b.qz + dqy * b.qw + dqz * b.qx;
  const nqz = dqw * b.qz + dqx * b.qy - dqy * b.qx + dqz * b.qw;
  const nqw = dqw * b.qw - dqx * b.qx - dqy * b.qy - dqz * b.qz;

  const invLen = 1 / Math.sqrt(nqx * nqx + nqy * nqy + nqz * nqz + nqw * nqw);
  b.qx = nqx * invLen;
  b.qy = nqy * invLen;
  b.qz = nqz * invLen;
  b.qw = nqw * invLen;
}

// Compute distance from ball center to a line segment (for goalposts & crossbar)
function collideBallWithSegment(
  b: BallState,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  radius: number,
  events: SimEvent[],
): boolean {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = b.x - ax;
  const apy = b.y - ay;
  const apz = b.z - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  const t = abLenSq > 0 ? clamp((apx * abx + apy * aby + apz * abz) / abLenSq, 0, 1) : 0;
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;

  const dx = b.x - cx;
  const dy = b.y - cy;
  const dz = b.z - cz;
  const distSq = dx * dx + dy * dy + dz * dz;
  const minDist = BALL_RADIUS + radius;

  if (distSq < minDist * minDist && distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const nz = dz / dist;
    const overlap = minDist - dist;
    b.x += nx * overlap;
    b.y += ny * overlap;
    b.z += nz * overlap;

    const vn = b.vx * nx + b.vy * ny + b.vz * nz;
    if (vn < 0) {
      b.vx -= (1 + POST_RESTITUTION) * vn * nx;
      b.vy -= (1 + POST_RESTITUTION) * vn * ny;
      b.vz -= (1 + POST_RESTITUTION) * vn * nz;
      const intensity = clamp(Math.abs(vn) / 18, 0.2, 1);
      events.push({ type: 'post', x: cx, y: cy, z: cz, intensity });
      return true;
    }
  }
  return false;
}

function getDifficultyParams(diff: AiDifficulty) {
  if (diff === 'casual') {
    return { speedScale: 0.78, reaction: 0.62, shotPower: 0.78, errorAngle: 0.22 };
  }
  if (diff === 'elite') {
    return { speedScale: 1.0, reaction: 0.96, shotPower: 0.98, errorAngle: 0.05 };
  }
  return { speedScale: 0.9, reaction: 0.82, shotPower: 0.88, errorAngle: 0.12 };
}

function computeAiInput(state: MatchState, p: PlayerState): PlayerInput {
  const inp = emptyInput();
  const b = state.ball;
  const diff = getDifficultyParams(state.difficulty);
  const attackDir = p.team === 'home' ? 1 : -1;
  const { halfLength, halfWidth } = getPitchDims(state.format);
  const ownGoalX = -attackDir * halfLength;
  const oppGoalX = attackDir * halfLength;

  if (state.phase === 'kickoff' || state.phase === 'lobby' || state.phase === 'fulltime') {
    return inp;
  }

  // Distance to ball
  const dxB = b.x - p.x;
  const dzB = b.z - p.z;
  const distB = Math.hypot(dxB, dzB);

  // Predict ball slightly ahead
  const predT = clamp(distB / 16, 0.05, 0.45) * diff.reaction;
  const px = clamp(b.x + b.vx * predT, -halfLength + 0.5, halfLength - 0.5);
  const pz = clamp(b.z + b.vz * predT, -halfWidth + 0.5, halfWidth - 0.5);

  if (p.role === 'keeper') {
    // Keeper stays near goal mouth, narrows angle, sweeps close balls
    const goalDist = Math.abs(b.x - ownGoalX);
    const boxDepth = state.format === '1v1' ? 4.5 : 8.5;
    const sweepDist = state.format === '1v1' ? 3.8 : 6.2;
    const inBox = goalDist < boxDepth && Math.abs(b.z) < (state.format === '1v1' ? 4.6 : 7.5);
    if (inBox && distB < sweepDist && Math.hypot(b.vx, b.vz) < 10) {
      const len = Math.max(0.01, Math.hypot(dxB, dzB));
      inp.moveX = dxB / len;
      inp.moveZ = dzB / len;
      inp.sprint = true;
      if (distB < 1.35) {
        inp.lobPressed = true;
      }
      return inp;
    }

    const angle = Math.atan2(b.z, Math.max(1.5, Math.abs(b.x - ownGoalX)));
    const targetZ = clamp(Math.sin(angle) * (GOAL_HALF_WIDTH - 0.75), -GOAL_HALF_WIDTH + 0.65, GOAL_HALF_WIDTH - 0.65);
    const targetX = ownGoalX + attackDir * clamp(1.25 + (goalDist < 12 ? 1.1 : 0.2), 1.1, 2.8);

    const mx = targetX - p.x;
    const mz = targetZ - p.z;
    const mLen = Math.hypot(mx, mz);
    if (mLen > 0.2) {
      inp.moveX = clamp(mx * 1.4, -1, 1);
      inp.moveZ = clamp(mz * 1.8, -1, 1);
      inp.sprint = Math.abs(mz) > 1.2 || (b.vx * -attackDir > 8 && goalDist < 16);
    }

    // Keeper dive trigger when fast shot heads toward goal
    const towardGoal = b.vx * -attackDir > 7.5;
    if (towardGoal && goalDist < 11 && p.diveTimer <= 0 && p.tackleCooldown <= 0) {
      const timeToLine = (ownGoalX - b.x) / (b.vx || -attackDir * 0.001);
      if (timeToLine > 0.08 && timeToLine < 0.72) {
        const projZ = b.z + b.vz * timeToLine;
        if (Math.abs(projZ) < GOAL_HALF_WIDTH + 0.9 && Math.abs(projZ - p.z) > 0.95) {
          inp.tacklePressed = true; // triggers dive in keeper handler
          inp.moveZ = projZ > p.z ? 1 : -1;
          inp.moveX = 0;
        }
      }
    }
    return inp;
  }

  // Practice mode defenders are chill
  if (state.mode === 'practice' && p.team === 'away') {
    const homeX = 8.5 + (p.slotIndex % 2) * 3;
    const homeZ = p.slotIndex === 3 ? -3.5 : 3.5;
    inp.moveX = clamp((homeX - p.x) * 0.5, -0.5, 0.5);
    inp.moveZ = clamp((homeZ - p.z) * 0.5, -0.5, 0.5);
    return inp;
  }

  // Determine who on this team is closest outfield active player to ball
  const teammates = state.players.filter((o) => o.active && o.team === p.team && o.role !== 'keeper');
  let closest = teammates[0] ?? p;
  let bestD = Infinity;
  for (const t of teammates) {
    const d = Math.hypot(b.x - t.x, b.z - t.z);
    if (d < bestD) {
      bestD = d;
      closest = t;
    }
  }
  const isChaser = closest.id === p.id || distB < 2.2;

  if (!isChaser) {
    // Support position: striker stays ahead, midfielder covers center & tracks back
    let targetX: number;
    let targetZ: number;
    if (p.role === 'striker') {
      targetX = clamp(b.x + attackDir * 7.5, -14, 15);
      targetZ = clamp(-b.z * 0.45, -8, 8);
    } else {
      targetX = clamp(b.x * 0.62 - attackDir * 6.5, -16, 12);
      targetZ = clamp(b.z * 0.4 + (b.z >= 0 ? -4.5 : 4.5), -9.5, 9.5);
    }
    const mx = targetX - p.x;
    const mz = targetZ - p.z;
    const ml = Math.hypot(mx, mz);
    if (ml > 0.7) {
      inp.moveX = mx / ml;
      inp.moveZ = mz / ml;
      inp.sprint = ml > 6.5 && p.stamina > 0.45;
    }
    return inp;
  }

  // Chaser logic
  const distToOppGoal = Math.hypot(oppGoalX - p.x, 0 - p.z);
  const inPossession = distB < 1.55 && b.y < 1.3;

  if (inPossession) {
    // Check if an opponent is very close
    let nearestOppDist = Infinity;
    for (const o of state.players) {
      if (o.active && o.team !== p.team) {
        const od = Math.hypot(o.x - p.x, o.z - p.z);
        if (od < nearestOppDist) nearestOppDist = od;
      }
    }

    // Choose target corner of opponent goal
    const aimCornerZ = b.z >= 0 ? -2.2 : 2.2;
    const jitter = Math.sin(state.tick * 0.13 + p.slotIndex * 2.1) * diff.errorAngle * 2.6;
    const tx = oppGoalX - p.x;
    const tz = aimCornerZ + jitter - p.z;
    const tl = Math.max(0.01, Math.hypot(tx, tz));
    inp.moveX = tx / tl;
    inp.moveZ = tz / tl;
    inp.sprint = nearestOppDist > 3.2 && distToOppGoal > 12;

    // Shoot when within range and facing goal
    const shootRange = state.format === '1v1' ? 11.5 : 16.5;
    if (distToOppGoal < shootRange && (p.x - ownGoalX) * attackDir > halfLength) {
      const shootChance = distToOppGoal < (state.format === '1v1' ? 8.0 : 11.5) ? 0.14 : 0.055;
      if (Math.sin(state.tick * 0.37 + p.slotIndex * 5.7) * 0.5 + 0.5 < shootChance * 2.2) {
        inp.shootHeld = true;
        inp.curl = b.z > 0.8 ? -attackDir * 0.7 : b.z < -0.8 ? attackDir * 0.7 : 0;
        if (distToOppGoal < (state.format === '1v1' ? 9.5 : 13.5) || p.charge > diff.shotPower * 0.7) {
          inp.shootRelease = clamp(0.55 + diff.shotPower * 0.4, 0.5, 0.96);
          inp.shootHeld = false;
        }
      }
    } else if (nearestOppDist < 2.2 && p.role === 'midfielder') {
      // Pass forward to open teammate striker
      inp.passPressed = true;
    }
  } else {
    // Move to intercept ball slightly on our own-goal side so AI doesn't kick own goals!
    const interceptX = px - attackDir * (distB < 3.5 && (px - p.x) * attackDir < 0 ? 0.6 : 0.15);
    const interceptZ = pz;
    const mx = interceptX - p.x;
    const mz = interceptZ - p.z;
    const ml = Math.max(0.01, Math.hypot(mx, mz));
    inp.moveX = mx / ml;
    inp.moveZ = mz / ml;
    inp.sprint = distB > 3.5 && p.stamina > 0.25;

    // Slide tackle if opponent has the ball nearby
    if (distB < 2.6 && distB > 1.25 && b.lastTouchTeam && b.lastTouchTeam !== p.team && p.tackleCooldown <= 0) {
      if (state.difficulty !== 'casual' && (state.tick + p.slotIndex * 19) % 75 === 0) {
        inp.tacklePressed = true;
      }
    }
  }

  return inp;
}

function isShotOnTarget(b: BallState, attackDir: number, halfLength: number): boolean {
  if (b.vx * attackDir <= 4) return false;
  const targetX = attackDir * halfLength;
  const t = (targetX - b.x) / b.vx;
  if (t <= 0 || t > 2.2) return false;
  const pz = b.z + b.vz * t;
  const py = b.y + b.vy * t - 0.5 * GRAVITY * t * t;
  return Math.abs(pz) < GOAL_HALF_WIDTH + 0.3 && py > -0.2 && py < GOAL_HEIGHT + 0.4;
}

function findPassTarget(state: MatchState, p: PlayerState, dirX: number, dirZ: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bestScore = -Infinity;
  for (const t of state.players) {
    if (!t.active || t.team !== p.team || t.id === p.id) continue;
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.8 || d > 34) continue;
    const dot = (dx * dirX + dz * dirZ) / d;
    if (dot < -0.25 && t.role === 'keeper') continue;
    const score = dot * 10 - d * 0.16 + (t.role !== 'keeper' ? 4.5 : -2.0);
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

export function stepMatchSimulation(
  state: MatchState,
  humanInputs: Record<string, PlayerInput>,
  dt: number = FIXED_DT,
): SimEvent[] {
  const events: SimEvent[] = [];
  state.tick++;

  const b = state.ball;

  // Handle phase timers
  if (state.phase === 'lobby') {
    return events;
  }

  if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = 'playing';
      events.push({ type: 'whistle', x: 0, y: 1, z: 0, intensity: 0.7 });
      events.push({ type: 'kickoff', x: 0, y: 0, z: 0, intensity: 0.6 });
    }
    // Keep players gently idling on kickoff countdown
    return events;
  }

  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    // Let ball keep bouncing inside the net with physics during celebration!
    stepBallPhysics(state, dt, events, false);
    for (const p of state.players) {
      p.vx *= 0.88;
      p.vz *= 0.88;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.runPhase += dt * 4;
      p.kickTimer = Math.max(0, p.kickTimer - dt);
      p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      p.diveTimer = Math.max(0, p.diveTimer - dt);
    }
    if (state.phaseTimer <= 0) {
      if (state.mode === 'attract' && (state.homeScore >= 5 || state.awayScore >= 5)) {
        resetMatch(state);
      } else if (state.timeRemaining <= 0 && state.mode !== 'practice') {
        if (state.homeScore === state.awayScore && !state.allowDraw) {
          startShootout(state, events);
        } else {
          state.phase = 'fulltime';
          events.push({ type: 'fulltime', x: 0, y: 1, z: 0, intensity: 1 });
        }
      } else {
        const nextKickoff: Team = state.lastGoal?.team === 'home' ? 'away' : 'home';
        resetPositionsForKickoff(state, nextKickoff);
        state.phase = 'kickoff';
        state.phaseTimer = 1.4;
      }
    }
    return events;
  }

  if (state.phase === 'shootout') {
    stepShootout(state, humanInputs, dt, events);
    return events;
  }

  if (state.phase === 'fulltime') {
    stepBallPhysics(state, dt, events, false);
    return events;
  }

  // Active 'playing' phase
  if (state.mode !== 'practice' && state.mode !== 'attract') {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    if (state.timeRemaining <= 0) {
      if (state.homeScore === state.awayScore && !state.allowDraw) {
        startShootout(state, events);
      } else {
        state.phase = 'fulltime';
        events.push({ type: 'fulltime', x: 0, y: 1, z: 0, intensity: 1 });
      }
      return events;
    }
  } else if (state.mode === 'attract') {
    state.timeRemaining = Math.max(10, state.timeRemaining - dt);
    if (state.timeRemaining <= 10) state.timeRemaining = state.matchDuration;
  }

  // Update each active player
  for (const p of state.players) {
    if (!p.active) continue;
    const inp = p.isBot || !p.controllerId
      ? computeAiInput(state, p)
      : humanInputs[p.controllerId] ?? emptyInput();

    p.kickTimer = Math.max(0, p.kickTimer - dt);
    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.touchCooldown = Math.max(0, p.touchCooldown - dt);

    let mx = Number.isFinite(inp.moveX) ? clamp(inp.moveX, -1, 1) : 0;
    let mz = Number.isFinite(inp.moveZ) ? clamp(inp.moveZ, -1, 1) : 0;
    const mag = Math.hypot(mx, mz);
    if (mag > 1) {
      mx /= mag;
      mz /= mag;
    }

    // Track stamina
    const sprinting = inp.sprint && mag > 0.15 && p.stamina > 0.05 && p.tackleTimer <= 0;
    if (sprinting) {
      p.stamina = Math.max(0, p.stamina - dt * 0.24);
    } else {
      p.stamina = Math.min(1, p.stamina + dt * (mag < 0.15 ? 0.28 : 0.11));
    }

    // Shot charge handling
    const distBall = Math.hypot(b.x - p.x, b.z - p.z);
    if (inp.shootHeld && p.stunTimer <= 0) {
      p.charge = Math.min(1, p.charge + dt * 1.45);
    }

    // Handle keeper dive
    if (p.role === 'keeper' && inp.tacklePressed && p.diveTimer <= 0 && p.tackleCooldown <= 0) {
      p.diveTimer = 0.56;
      p.tackleCooldown = 1.15;
      p.diveDir = mz >= 0 ? 1 : -1;
      p.vz = p.diveDir * 8.4;
      p.vx *= 0.25;
      events.push({ type: 'tackle', x: p.x, y: 0.1, z: p.z, intensity: 0.45 });
    } else if (p.role !== 'keeper' && inp.tacklePressed && p.tackleTimer <= 0 && p.tackleCooldown <= 0 && p.stunTimer <= 0) {
      // Slide tackle lunge
      const dirX = mag > 0.1 ? mx : Math.cos(p.yaw);
      const dirZ = mag > 0.1 ? mz : -Math.sin(p.yaw);
      p.yaw = Math.atan2(-dirZ, dirX);
      p.vx = dirX * 11.4;
      p.vz = dirZ * 11.4;
      p.tackleTimer = 0.38;
      p.tackleCooldown = 0.95;
      events.push({ type: 'tackle', x: p.x, y: 0.05, z: p.z, intensity: 0.65 });
    }

    if (p.tackleTimer > 0) {
      p.vx *= 0.92;
      p.vz *= 0.92;
    } else if (p.diveTimer > 0) {
      p.vx *= 0.9;
      p.vz *= 0.95;
    } else if (p.stunTimer > 0) {
      p.vx *= 0.85;
      p.vz *= 0.85;
    } else {
      const baseSpeed = p.role === 'keeper' ? 6.6 : 6.95;
      const sprintBonus = p.role === 'keeper' ? 1.55 : 2.35;
      const dribbleSlow = distBall < 1.35 && b.y < 1.0 ? 0.92 : 1.0;
      const chargeSlow = p.charge > 0.1 ? 0.88 : 1.0;
      const maxSpeed = (baseSpeed + (sprinting ? sprintBonus : 0)) * dribbleSlow * chargeSlow;

      const targetVx = mx * maxSpeed;
      const targetVz = mz * maxSpeed;
      const accel = mag > 0.05 ? 24.0 : 18.0;
      const step = accel * dt;
      const dvx = targetVx - p.vx;
      const dvz = targetVz - p.vz;
      const dvLen = Math.hypot(dvx, dvz);
      if (dvLen > step) {
        p.vx += (dvx / dvLen) * step;
        p.vz += (dvz / dvLen) * step;
      } else {
        p.vx = targetVx;
        p.vz = targetVz;
      }

      if (mag > 0.12) {
        const targetYaw = Math.atan2(-mz, mx);
        const diff = normalizeAngleDiff(targetYaw, p.yaw);
        p.yaw += clamp(diff, -12 * dt, 12 * dt);
      }
    }

    // Integrate player position
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    // Keep players inside pitch perimeter boards
    const { halfLength, halfWidth } = getPitchDims(state.format);
    const pad = PLAYER_RADIUS + 0.15;
    p.x = clamp(p.x, -halfLength + pad, halfLength - pad);
    p.z = clamp(p.z, -halfWidth + pad, halfWidth - pad);

    const speed = Math.hypot(p.vx, p.vz);
    if (speed > 0.35 && p.tackleTimer <= 0 && p.diveTimer <= 0) {
      p.runPhase += dt * (2.6 + speed * 1.15);
    }

    // Release shot / pass / lob interactions with ball
    const strikeReach = p.role === 'keeper' ? 1.85 : 1.62;
    const hitHeight = p.role === 'keeper' ? KEEPER_REACH_Y : 1.6;
    const inStrikeRange = distBall < strikeReach && b.y < hitHeight;

    // Shoot release
    if (typeof inp.shootRelease === 'number') {
      const power = clamp(inp.shootRelease, 0.12, 1.0);
      p.charge = 0;
      if (inStrikeRange && p.touchCooldown <= 0) {
        const aimX = mag > 0.1 ? mx : Math.cos(p.yaw);
        const aimZ = mag > 0.1 ? mz : -Math.sin(p.yaw);
        const norm = Math.max(0.001, Math.hypot(aimX, aimZ));
        const fx = aimX / norm;
        const fz = aimZ / norm;

        // Realistic shot speed (16 m/s tap up to 31.5 m/s thunderbolt ~113 km/h!)
        const shotSpeed = 14.5 + power * 17.0;
        const loftAngle = 0.08 + power * 0.24; // slightly rises with power
        b.vx = fx * Math.cos(loftAngle) * shotSpeed + p.vx * 0.15;
        b.vz = fz * Math.cos(loftAngle) * shotSpeed + p.vz * 0.15;
        b.vy = Math.sin(loftAngle) * shotSpeed + (b.y > 0.45 ? 1.2 : 0.4);

        // Apply authentic Magnus spin (sidespin curl from explicit curl or lateral movement!)
        const rightX = -fz;
        const rightZ = fx;
        const lateralSpeed = p.vx * rightX + p.vz * rightZ;
        const spinY = clamp((inp.curl || 0) * 18 + lateralSpeed * 2.1, -24, 24) * (0.45 + power * 0.75);
        // Subtle topspin dips hard shots under the bar!
        const topspinMag = 6 + power * 10;
        b.wy = spinY;
        b.wx = fz * topspinMag;
        b.wz = -fx * topspinMag;

        b.lastTouchTeam = p.team;
        b.lastTouchPlayerId = p.id;
        b.lastShotSpeed = Math.hypot(b.vx, b.vy, b.vz);
        b.lastShotCurl = Math.abs(b.wy);

        p.kickTimer = 0.28;
        p.touchCooldown = 0.22;
        p.yaw = Math.atan2(-fz, fx);

        // Stats
        const attackDir = p.team === 'home' ? 1 : -1;
        if (b.x * attackDir > -4) {
          if (p.team === 'home') state.stats.homeShots++;
          else state.stats.awayShots++;
          if (isShotOnTarget(b, attackDir, halfLength)) {
            if (p.team === 'home') state.stats.homeOnTarget++;
            else state.stats.awayOnTarget++;
          }
        }
        const speedKmh = Math.round(b.lastShotSpeed * 3.6);
        if (speedKmh > state.stats.topShotSpeedKmh) state.stats.topShotSpeedKmh = speedKmh;

        events.push({ type: 'kick', x: b.x, y: b.y, z: b.z, intensity: clamp(0.4 + power * 0.6, 0, 1), team: p.team });
      } else {
        // Play whiff swing animation
        p.kickTimer = 0.22;
      }
    }

    // Ground Pass (smart assist cone toward open teammate)
    if (inp.passPressed && inStrikeRange && p.touchCooldown <= 0) {
      let fx = mag > 0.1 ? mx : Math.cos(p.yaw);
      let fz = mag > 0.1 ? mz : -Math.sin(p.yaw);
      const norm = Math.max(0.001, Math.hypot(fx, fz));
      fx /= norm;
      fz /= norm;

      const target = findPassTarget(state, p, fx, fz);
      let passSpeed = 16.5;
      if (target) {
        const tx = target.x + target.vx * 0.22 - b.x;
        const tz = target.z + target.vz * 0.22 - b.z;
        const td = Math.max(0.01, Math.hypot(tx, tz));
        fx = tx / td;
        fz = tz / td;
        passSpeed = clamp(10.5 + td * 0.72, 11.5, 20.5);
      }

      b.vx = fx * passSpeed;
      b.vz = fz * passSpeed;
      b.vy = 0.8;
      b.wy = 0;
      b.wx = fz * 5;
      b.wz = -fx * 5;
      b.lastTouchTeam = p.team;
      b.lastTouchPlayerId = p.id;
      p.kickTimer = 0.2;
      p.touchCooldown = 0.2;
      p.yaw = Math.atan2(-fz, fx);
      events.push({ type: 'pass', x: b.x, y: b.y, z: b.z, intensity: 0.45, team: p.team });
    }

    // Lob / Chip / Cross
    if (inp.lobPressed && inStrikeRange && p.touchCooldown <= 0) {
      let fx = mag > 0.1 ? mx : Math.cos(p.yaw);
      let fz = mag > 0.1 ? mz : -Math.sin(p.yaw);
      const norm = Math.max(0.001, Math.hypot(fx, fz));
      fx /= norm;
      fz /= norm;

      const lobSpeed = 13.8;
      b.vx = fx * lobSpeed + p.vx * 0.15;
      b.vz = fz * lobSpeed + p.vz * 0.15;
      b.vy = 8.9; // high soaring arc!
      b.wy = (inp.curl || 0) * 14;
      // Backspin checks up on landing
      b.wx = -fz * 9.0;
      b.wz = fx * 9.0;
      b.lastTouchTeam = p.team;
      b.lastTouchPlayerId = p.id;
      p.kickTimer = 0.26;
      p.touchCooldown = 0.24;
      p.yaw = Math.atan2(-fz, fx);
      events.push({ type: 'lob', x: b.x, y: b.y, z: b.z, intensity: 0.65, team: p.team });
    }

    // Keep ball dribbling naturally or resolve keeper saves / tackles
    resolvePlayerBallCollision(state, p, events);
  }

  // Player-to-player separation & slide tackle knockback
  for (let i = 0; i < state.players.length; i++) {
    const a = state.players[i];
    if (!a.active) continue;
    for (let j = i + 1; j < state.players.length; j++) {
      const c = state.players[j];
      if (!c.active) continue;
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = PLAYER_RADIUS * 1.9;
      if (dist < minDist && dist > 1e-4) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        c.x += nx * overlap;
        c.z += nz * overlap;

        if (a.team !== c.team) {
          if (a.tackleTimer > 0.1 && c.stunTimer <= 0 && c.role !== 'keeper') {
            c.stunTimer = 0.55;
            c.vx = nx * 5.2;
            c.vz = nz * 5.2;
            c.charge = 0;
          } else if (c.tackleTimer > 0.1 && a.stunTimer <= 0 && a.role !== 'keeper') {
            a.stunTimer = 0.55;
            a.vx = -nx * 5.2;
            a.vz = -nz * 5.2;
            a.charge = 0;
          }
        }
      }
    }
  }

  // Possession stat tracking
  if (b.lastTouchTeam === 'home') state.stats.homePossessionTicks++;
  else if (b.lastTouchTeam === 'away') state.stats.awayPossessionTicks++;

  // Step realistic 3D ball physics
  stepBallPhysics(state, dt, events, true);

  return events;
}

function resolvePlayerBallCollision(state: MatchState, p: PlayerState, events: SimEvent[]): void {
  const b = state.ball;
  const dx = b.x - p.x;
  const dz = b.z - p.z;
  const horizDist = Math.hypot(dx, dz);

  // Goalkeeper diving reach is generous & athletic
  if (p.role === 'keeper' && p.diveTimer > 0) {
    if (horizDist < 1.38 && b.y < KEEPER_REACH_Y + 0.1 && p.touchCooldown <= 0) {
      const clearDir = p.team === 'home' ? 1 : -1;
      const incomingSpeed = Math.hypot(b.vx, b.vz);
      const deflectSpeed = clamp(incomingSpeed * 0.55 + 6.5, 9, 17);
      const spreadZ = clamp(dz * 1.4, -0.75, 0.75);
      b.vx = clearDir * deflectSpeed;
      b.vz = spreadZ * deflectSpeed + p.vz * 0.4;
      b.vy = clamp(2.8 + Math.abs(b.vy) * 0.35, 2.5, 6.2);
      b.lastTouchTeam = p.team;
      b.lastTouchPlayerId = p.id;
      p.touchCooldown = 0.32;
      if (p.team === 'home') state.stats.homeSaves++;
      else state.stats.awaySaves++;
      events.push({ type: 'save', x: b.x, y: b.y, z: b.z, intensity: clamp(incomingSpeed / 22, 0.4, 1), team: p.team });
      return;
    }
  }

  // Normal standing body/foot touch or slide tackle knock
  const contactDist = p.role === 'keeper' ? 0.92 : p.tackleTimer > 0 ? 1.05 : PLAYER_RADIUS + BALL_RADIUS + 0.18;
  const maxBodyY = p.role === 'keeper' ? 2.0 : 1.75;

  if (horizDist < contactDist && b.y < maxBodyY + BALL_RADIUS) {
    const nx = horizDist > 1e-4 ? dx / horizDist : Math.cos(p.yaw);
    const nz = horizDist > 1e-4 ? dz / horizDist : -Math.sin(p.yaw);

    if (p.tackleTimer > 0 && p.touchCooldown <= 0) {
      // Crisp slide tackle poke
      const spd = Math.hypot(p.vx, p.vz);
      b.vx = nx * (spd + 6.5);
      b.vz = nz * (spd + 6.5);
      b.vy = 1.6;
      b.lastTouchTeam = p.team;
      b.lastTouchPlayerId = p.id;
      p.touchCooldown = 0.25;
      events.push({ type: 'kick', x: b.x, y: b.y, z: b.z, intensity: 0.5, team: p.team });
      return;
    }

    // Smooth dribbling cushion vs deflection
    const relVx = b.vx - p.vx;
    const relVz = b.vz - p.vz;
    const approach = -(relVx * nx + relVz * nz);

    // Keeper standing save on fast shot
    if (p.role === 'keeper' && approach > 7.5 && p.touchCooldown <= 0) {
      const clearDir = p.team === 'home' ? 1 : -1;
      b.vx = clearDir * Math.max(8, approach * 0.55);
      b.vz = nz * 6.5;
      b.vy = 3.2;
      b.lastTouchTeam = p.team;
      b.lastTouchPlayerId = p.id;
      p.touchCooldown = 0.28;
      if (p.team === 'home') state.stats.homeSaves++;
      else state.stats.awaySaves++;
      events.push({ type: 'save', x: b.x, y: b.y, z: b.z, intensity: clamp(approach / 22, 0.4, 1), team: p.team });
      return;
    }

    const pSpeed = Math.hypot(p.vx, p.vz);
    if (pSpeed > 0.6 && approach < 9.0 && p.touchCooldown <= 0) {
      // Natural forward dribble tap slightly ahead of running boots
      const faceX = Math.cos(p.yaw);
      const faceZ = -Math.sin(p.yaw);
      const lead = p.role === 'keeper' ? 0.65 : 0.72;
      const goalX = p.x + faceX * lead;
      const goalZ = p.z + faceZ * lead;

      b.vx = b.vx * 0.42 + (p.vx * 1.12 + (goalX - b.x) * 8.5) * 0.58;
      b.vz = b.vz * 0.42 + (p.vz * 1.12 + (goalZ - b.z) * 8.5) * 0.58;
      if (b.y > BALL_RADIUS + 0.35 && b.y < 1.2) {
        // Chest trap damp
        b.vy *= 0.4;
      }
      b.lastTouchTeam = p.team;
      b.lastTouchPlayerId = p.id;
      p.touchCooldown = 0.06;
    } else if (horizDist < PLAYER_RADIUS + BALL_RADIUS) {
      // Solid elastic push separation
      const overlap = PLAYER_RADIUS + BALL_RADIUS - horizDist;
      b.x += nx * overlap;
      b.z += nz * overlap;
      if (approach > 0) {
        b.vx += nx * approach * 1.35;
        b.vz += nz * approach * 1.35;
        b.lastTouchTeam = p.team;
        b.lastTouchPlayerId = p.id;
        if (approach > 6) {
          events.push({ type: 'bounce', x: b.x, y: b.y, z: b.z, intensity: clamp(approach / 18, 0.2, 0.7) });
        }
      }
    }
  }
}

function stepBallPhysics(
  state: MatchState,
  dt: number,
  events: SimEvent[],
  checkGoals: boolean,
): void {
  const b = state.ball;
  const { halfLength, halfWidth } = getPitchDims(state.format);
  const substeps = 3;
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);

    // Aerodynamic drag + Gravity
    const dragFactor = AIR_DRAG_LINEAR + AIR_DRAG_QUAD * speed;
    let ax = -b.vx * dragFactor;
    let ay = -GRAVITY - b.vy * dragFactor;
    let az = -b.vz * dragFactor;

    // Magnus Force: F = k * (ω × v)
    if (speed > 1.2) {
      ax += MAGNUS_STRENGTH * (b.wy * b.vz - b.wz * b.vy);
      ay += MAGNUS_STRENGTH * (b.wz * b.vx - b.wx * b.vz);
      az += MAGNUS_STRENGTH * (b.wx * b.vy - b.wy * b.vx);
    }

    b.vx += ax * subDt;
    b.vy += ay * subDt;
    b.vz += az * subDt;

    b.x += b.vx * subDt;
    b.y += b.vy * subDt;
    b.z += b.vz * subDt;

    // Spin damping in air
    const airSpinDamp = Math.exp(-SPIN_DAMP_AIR * subDt);
    b.wx *= airSpinDamp;
    b.wy *= airSpinDamp;
    b.wz *= airSpinDamp;

    // Turf collision & realistic spin-friction coupling
    if (b.y < BALL_RADIUS) {
      b.y = BALL_RADIUS;
      if (b.vy < -1.1) {
        const impact = Math.abs(b.vy);
        b.vy = impact * TURF_RESTITUTION;
        // Spin affects bounce speed & angle!
        // Rolling velocity of bottom point: v_bottom = v + ω × (0, -R, 0) = (vx - wz*R, vz + wx*R)
        const kickX = (b.wz * BALL_RADIUS - b.vx) * 0.16;
        const kickZ = (-b.wx * BALL_RADIUS - b.vz) * 0.16;
        b.vx += kickX;
        b.vz += kickZ;
        b.wx *= 0.72;
        b.wy *= 0.74;
        b.wz *= 0.72;
        if (s === 0 && impact > 2.2) {
          events.push({ type: 'bounce', x: b.x, y: 0, z: b.z, intensity: clamp(impact / 12, 0.15, 0.9) });
        }
      } else {
        b.vy = 0;
        // Rolling resistance on lush grass
        const hSpeed = Math.hypot(b.vx, b.vz);
        if (hSpeed > 0.02) {
          const decel = TURF_ROLL_FRICTION * subDt;
          const factor = Math.max(0, (hSpeed - decel) / hSpeed);
          b.vx *= factor;
          b.vz *= factor;
          // Couple roll angular velocity cleanly to linear motion
          b.wz = -b.vx / BALL_RADIUS;
          b.wx = b.vz / BALL_RADIUS;
        } else {
          b.vx = 0;
          b.vz = 0;
          b.wx *= 0.85;
          b.wz *= 0.85;
        }
        b.wy *= Math.exp(-SPIN_DAMP_GROUND * subDt);
      }
    }

    // Visual quaternion rotation
    integrateQuaternion(b, subDt);

    // Exact Goal Frame Posts & Crossbar collisions (Home -X, Away +X)
    for (const side of [-1, 1]) {
      const gx = side * halfLength;
      // Left post
      collideBallWithSegment(b, gx, 0, -GOAL_HALF_WIDTH, gx, GOAL_HEIGHT, -GOAL_HALF_WIDTH, POST_RADIUS, events);
      // Right post
      collideBallWithSegment(b, gx, 0, GOAL_HALF_WIDTH, gx, GOAL_HEIGHT, GOAL_HALF_WIDTH, POST_RADIUS, events);
      // Crossbar
      collideBallWithSegment(
        b,
        gx,
        GOAL_HEIGHT,
        -GOAL_HALF_WIDTH,
        gx,
        GOAL_HEIGHT,
        GOAL_HALF_WIDTH,
        POST_RADIUS,
        events,
      );
    }

    // Sideline perimeter boards (Z walls)
    if (b.z > halfWidth - BALL_RADIUS) {
      b.z = halfWidth - BALL_RADIUS;
      if (b.vz > 0) {
        const imp = b.vz;
        b.vz = -b.vz * WALL_RESTITUTION;
        if (imp > 3 && s === 0) events.push({ type: 'wall', x: b.x, y: b.y, z: halfWidth, intensity: clamp(imp / 18, 0.2, 0.7) });
      }
    } else if (b.z < -halfWidth + BALL_RADIUS) {
      b.z = -halfWidth + BALL_RADIUS;
      if (b.vz < 0) {
        const imp = -b.vz;
        b.vz = -b.vz * WALL_RESTITUTION;
        if (imp > 3 && s === 0) events.push({ type: 'wall', x: b.x, y: b.y, z: -halfWidth, intensity: clamp(imp / 18, 0.2, 0.7) });
      }
    }

    // Check if inside goal mouth X/Z/Y
    const inGoalMouthZ = Math.abs(b.z) < GOAL_HALF_WIDTH - BALL_RADIUS * 0.45;
    const inGoalMouthY = b.y < GOAL_HEIGHT - BALL_RADIUS * 0.35;
    const insideGoalX = Math.abs(b.x) > halfLength - BALL_RADIUS * 0.1;

    if (insideGoalX && inGoalMouthZ && inGoalMouthY) {
      // Soft damped net cage containment!
      const side = b.x > 0 ? 1 : -1;
      const backX = side * (halfLength + GOAL_DEPTH - BALL_RADIUS);
      if (side > 0 && b.x > backX) {
        b.x = backX;
        const imp = Math.abs(b.vx);
        b.vx = -imp * 0.18;
        b.vz *= 0.55;
        b.vy *= 0.55;
        events.push({ type: 'net', x: b.x, y: b.y, z: b.z, intensity: clamp(imp / 16, 0.25, 1), team: 'home' });
      } else if (side < 0 && b.x < backX) {
        b.x = backX;
        const imp = Math.abs(b.vx);
        b.vx = imp * 0.18;
        b.vz *= 0.55;
        b.vy *= 0.55;
        events.push({ type: 'net', x: b.x, y: b.y, z: b.z, intensity: clamp(imp / 16, 0.25, 1), team: 'away' });
      }
      // Side nets
      const sideLim = GOAL_HALF_WIDTH - BALL_RADIUS;
      if (b.z > sideLim) {
        b.z = sideLim;
        const imp = Math.abs(b.vz);
        b.vz = -imp * 0.2;
        events.push({ type: 'net', x: b.x, y: b.y, z: b.z, intensity: clamp(imp / 14, 0.2, 0.9) });
      } else if (b.z < -sideLim) {
        b.z = -sideLim;
        const imp = Math.abs(b.vz);
        b.vz = imp * 0.2;
        events.push({ type: 'net', x: b.x, y: b.y, z: b.z, intensity: clamp(imp / 14, 0.2, 0.9) });
      }
      // Roof net
      if (b.y > GOAL_HEIGHT - BALL_RADIUS) {
        b.y = GOAL_HEIGHT - BALL_RADIUS;
        b.vy = -Math.abs(b.vy) * 0.22;
        events.push({ type: 'net', x: b.x, y: b.y, z: b.z, intensity: 0.45 });
      }

      // Score trigger when whole ball crosses goal line!
      if (checkGoals && state.phase === 'playing' && Math.abs(b.x) > halfLength + BALL_RADIUS * 0.65) {
        const scoringTeam: Team = b.x > 0 ? 'home' : 'away';
        if (scoringTeam === 'home') state.homeScore++;
        else state.awayScore++;

        const scorer =
          state.players.find((p) => p.active && p.id === b.lastTouchPlayerId && p.team === scoringTeam) ??
          state.players.find((p) => p.active && p.team === scoringTeam && p.role === 'striker') ??
          state.players.find((p) => p.active && p.team === scoringTeam)!;

        state.lastGoal = {
          team: scoringTeam,
          scorerName: scorer.name,
          scorerNumber: scorer.number,
          speedKmh: Math.round(Math.max(b.lastShotSpeed, speed) * 3.6),
          curlDeg: Math.round(Math.min(48, b.lastShotCurl * 1.45)),
        };

        state.phase = 'goal';
        state.phaseTimer = 2.8;
        events.push({ type: 'goal', x: b.x, y: b.y, z: b.z, intensity: 1, team: scoringTeam });
        return;
      }
    } else {
      // End-line advertising boards outside goal opening
      if (b.x > halfLength - BALL_RADIUS && !(inGoalMouthZ && inGoalMouthY)) {
        b.x = halfLength - BALL_RADIUS;
        if (b.vx > 0) {
          const imp = b.vx;
          b.vx = -b.vx * WALL_RESTITUTION;
          if (imp > 3 && s === 0) events.push({ type: 'wall', x: halfLength, y: b.y, z: b.z, intensity: clamp(imp / 18, 0.2, 0.7) });
        }
      } else if (b.x < -halfLength + BALL_RADIUS && !(inGoalMouthZ && inGoalMouthY)) {
        b.x = -halfLength + BALL_RADIUS;
        if (b.vx < 0) {
          const imp = -b.vx;
          b.vx = -b.vx * WALL_RESTITUTION;
          if (imp > 3 && s === 0) events.push({ type: 'wall', x: -halfLength, y: b.y, z: b.z, intensity: clamp(imp / 18, 0.2, 0.7) });
        }
      }
    }
  }
}

export function startShootout(state: MatchState, events: SimEvent[]): void {
  const so: ShootoutState = {
    kickingTeam: 'home',
    homeKicks: [],
    awayKicks: [],
    homeScore: 0,
    awayScore: 0,
    round: 1,
    subPhase: 'aim',
    timer: 9.0,
    lastOutcome: null,
    aimZ: 0,
    aimY: 1.15,
    winner: null,
  };
  state.shootout = so;
  state.phase = 'shootout';
  setupShootoutKick(state, 'home');
  events.push({ type: 'whistle', x: 0, y: 1, z: 0, intensity: 0.9 });
}

function getShootoutActors(state: MatchState, kickingTeam: Team): { shooter: PlayerState; keeper: PlayerState } {
  const defTeam: Team = kickingTeam === 'home' ? 'away' : 'home';
  const shooter =
    state.players.find((p) => p.active && p.team === kickingTeam && !p.isBot && p.role !== 'keeper') ??
    state.players.find((p) => p.active && p.team === kickingTeam && p.role === 'striker') ??
    state.players.find((p) => p.active && p.team === kickingTeam)!;

  const keeperSlot = defTeam === 'home' ? 2 : 5;
  const keeper = state.players[keeperSlot];
  keeper.active = true;
  return { shooter, keeper };
}

function setupShootoutKick(state: MatchState, kickingTeam: Team): void {
  const so = state.shootout;
  if (!so) return;

  const { spotX, keeperX } = getPenaltyPositions(state.format);

  so.kickingTeam = kickingTeam;
  so.subPhase = 'aim';
  so.timer = 9.0;
  so.lastOutcome = null;
  so.aimZ = 0;
  so.aimY = 1.15;

  state.ball = createBallState();
  state.ball.x = spotX;
  state.ball.y = BALL_RADIUS;
  state.ball.z = 0;

  const { shooter, keeper } = getShootoutActors(state, kickingTeam);

  let benchIdx = 0;
  for (const p of state.players) {
    p.vx = 0;
    p.vz = 0;
    p.charge = 0;
    p.kickTimer = 0;
    p.tackleTimer = 0;
    p.diveTimer = 0;
    p.stunTimer = 0;
    p.touchCooldown = 0;

    if (p.id === shooter.id) {
      p.x = spotX - 1.5;
      p.z = 0;
      p.yaw = 0;
    } else if (p.id === keeper.id) {
      p.x = keeperX;
      p.z = 0;
      p.yaw = Math.PI;
    } else {
      p.x = -1.5 - (benchIdx % 2) * 1.4;
      p.z = -3.6 + benchIdx * 2.2;
      p.yaw = 0;
      benchIdx++;
    }
  }
}

function isShootoutDecided(so: ShootoutState): Team | null {
  const hCount = so.homeKicks.length;
  const aCount = so.awayKicks.length;

  if (hCount <= 5 && aCount <= 5) {
    const hLeft = 5 - hCount;
    const aLeft = 5 - aCount;
    if (so.homeScore > so.awayScore + aLeft) return 'home';
    if (so.awayScore > so.homeScore + hLeft) return 'away';
    return null;
  }

  // Sudden death: decided only after both teams have taken an equal number of kicks
  if (hCount === aCount && so.homeScore !== so.awayScore) {
    return so.homeScore > so.awayScore ? 'home' : 'away';
  }
  return null;
}

function finishShootoutKick(state: MatchState, outcome: ShootoutOutcome, events: SimEvent[]): void {
  const so = state.shootout;
  if (!so || so.subPhase === 'result') return;

  so.subPhase = 'result';
  so.timer = 1.65;
  so.lastOutcome = outcome;

  if (so.kickingTeam === 'home') {
    so.homeKicks.push(outcome);
    if (outcome === 'goal') so.homeScore++;
  } else {
    so.awayKicks.push(outcome);
    if (outcome === 'goal') so.awayScore++;
  }

  const b = state.ball;
  if (outcome === 'goal') {
    events.push({ type: 'goal', x: b.x, y: b.y, z: b.z, intensity: 1, team: so.kickingTeam });
  } else if (outcome === 'saved') {
    events.push({ type: 'save', x: b.x, y: b.y, z: b.z, intensity: 0.9 });
  } else {
    events.push({ type: 'whistle', x: b.x, y: 1, z: b.z, intensity: 0.65 });
  }
}

function getShootoutKeeperInput(state: MatchState, keeper: PlayerState, humanInputs: Record<string, PlayerInput>): PlayerInput | null {
  // In local2p or online, let the defending team's human player dive the keeper left/right!
  const humanOnDefTeam = state.players.find(
    (p) => p.active && p.team === keeper.team && !p.isBot && p.controllerId && humanInputs[p.controllerId],
  );
  if (humanOnDefTeam?.controllerId) {
    return humanInputs[humanOnDefTeam.controllerId];
  }
  return null;
}

function stepShootout(
  state: MatchState,
  humanInputs: Record<string, PlayerInput>,
  dt: number,
  events: SimEvent[],
): void {
  const so = state.shootout;
  if (!so) return;

  const { shooter, keeper } = getShootoutActors(state, so.kickingTeam);
  const { halfLength } = getPitchDims(state.format);
  const { spotX } = getPenaltyPositions(state.format);
  const b = state.ball;

  shooter.kickTimer = Math.max(0, shooter.kickTimer - dt);
  keeper.diveTimer = Math.max(0, keeper.diveTimer - dt);

  if (so.subPhase === 'aim') {
    so.timer -= dt;
    const isHumanShooter = !shooter.isBot && Boolean(shooter.controllerId);
    const sInp = isHumanShooter && shooter.controllerId ? humanInputs[shooter.controllerId] ?? emptyInput() : null;
    const kInp = getShootoutKeeperInput(state, keeper, humanInputs);

    // Let human keeper position slightly left/right along goal line using moveX (A/D or Left/Right)
    if (kInp) {
      keeper.z = clamp(keeper.z + kInp.moveX * 4.4 * dt, -GOAL_HALF_WIDTH + 0.85, GOAL_HALF_WIDTH - 0.85);
    }

    let shouldKick = false;
    let power = 0.78;

    if (sInp) {
      // Camera looks down +X: moveX (-1..+1) maps to Left/Right (-Z..+Z), moveZ (-1 up..+1 down) maps to Height (+Y..-Y)
      so.aimZ = clamp(so.aimZ + sInp.moveX * 6.8 * dt, -GOAL_HALF_WIDTH + 0.35, GOAL_HALF_WIDTH - 0.35);
      so.aimY = clamp(so.aimY - sInp.moveZ * 3.8 * dt, 0.36, GOAL_HEIGHT - 0.32);

      if (sInp.shootHeld) {
        shooter.charge = Math.min(1, shooter.charge + dt * 1.45);
      }
      if (typeof sInp.shootRelease === 'number') {
        power = clamp(sInp.shootRelease, 0.3, 1);
        shouldKick = true;
      } else if (sInp.passPressed || so.timer <= 0) {
        power = Math.max(0.65, shooter.charge);
        shouldKick = true;
      }
    } else {
      // AI shooter picks a realistic corner and height, firing after ~1.35s
      const seed = Math.sin(so.round * 4.7 + (so.kickingTeam === 'home' ? 1.3 : 3.9) + state.homeScore * 0.9 + state.awayScore * 1.7);
      const seedY = Math.cos(so.round * 3.1 + (so.kickingTeam === 'home' ? 2.1 : 0.7));
      const targetZ = Math.sign(seed || 1) * (1.25 + Math.abs(seed) * 1.85);
      const targetY = 0.55 + Math.abs(seedY) * 1.55;
      so.aimZ = clamp(so.aimZ + (targetZ - so.aimZ) * dt * 3.8, -GOAL_HALF_WIDTH + 0.45, GOAL_HALF_WIDTH - 0.45);
      so.aimY = clamp(so.aimY + (targetY - so.aimY) * dt * 3.8, 0.42, GOAL_HEIGHT - 0.42);
      if (so.timer <= 7.65) {
        power = 0.62 + Math.abs(seed) * 0.3;
        shouldKick = true;
      }
    }

    if (shouldKick) {
      shooter.charge = 0;
      shooter.kickTimer = 0.28;
      shooter.x = spotX - 0.45;
      shooter.yaw = Math.atan2(-so.aimZ, halfLength - spotX);

      // Solve ballistic velocity so the ball hits right at (halfLength, so.aimY, so.aimZ)
      const dx = halfLength - b.x;
      const dz = so.aimZ - b.z;
      const horizDist = Math.max(0.1, Math.hypot(dx, dz));
      const speed = 21.5 + power * 9.5;
      const flightTime = horizDist / speed;
      b.vx = (dx / horizDist) * speed;
      b.vz = (dz / horizDist) * speed;
      // Gravity-compensated vertical velocity to strike exact aimed height
      b.vy = (so.aimY - b.y + 0.5 * GRAVITY * flightTime * flightTime) / Math.max(0.18, flightTime);
      b.wy = clamp(sInp ? sInp.curl * 8 : 0, -10, 10);
      b.wx = (dz / horizDist) * 5;
      b.wz = -(dx / horizDist) * 5;
      b.lastTouchTeam = so.kickingTeam;
      b.lastTouchPlayerId = shooter.id;
      b.lastShotSpeed = Math.hypot(b.vx, b.vy, b.vz);
      b.lastShotCurl = Math.abs(b.wy);

      // Commit goalkeeper dive based on human input (moveX) or AI guess
      keeper.diveTimer = 0.62;
      if (kInp && Math.abs(kInp.moveX) > 0.12) {
        keeper.diveDir = Math.sign(kInp.moveX);
        keeper.vz = keeper.diveDir * 8.2;
      } else {
        const saveChance = state.difficulty === 'elite' ? 0.42 : state.difficulty === 'pro' ? 0.30 : 0.20;
        const roll = Math.abs(Math.sin(state.tick * 1.37 + so.round * 3.1 + so.aimZ * 2.3));
        const shotSide = Math.abs(so.aimZ) < 0.55 ? 0 : Math.sign(so.aimZ);
        if (roll < saveChance) {
          // Guess correctly
          keeper.diveDir = shotSide;
          keeper.vz = shotSide === 0 ? 0 : shotSide * 7.6;
        } else {
          // Dive the opposite direction so well-placed shots score cleanly!
          const wrongDir = shotSide === 0 ? (roll < 0.65 ? 1 : -1) : -shotSide;
          keeper.diveDir = wrongDir;
          keeper.vz = wrongDir * 7.9;
        }
      }

      so.subPhase = 'flight';
      so.timer = 1.45;
      events.push({ type: 'kick', x: b.x, y: b.y, z: b.z, intensity: 0.75 + power * 0.25, team: so.kickingTeam });
    }
    return;
  }

  if (so.subPhase === 'flight') {
    so.timer -= dt;
    // Allow defending human player to steer dive slightly mid-flight with Left/Right (moveX)
    const kInp = getShootoutKeeperInput(state, keeper, humanInputs);
    if (kInp && Math.abs(kInp.moveX) > 0.12) {
      keeper.vz += Math.sign(kInp.moveX) * 10.5 * dt;
    }
    keeper.z = clamp(keeper.z + keeper.vz * dt, -GOAL_HALF_WIDTH + 0.55, GOAL_HALF_WIDTH - 0.55);
    keeper.vz *= 0.96;

    stepBallPhysics(state, dt, events, false);

    // Fair 3D goalkeeper save check (high corner shots can beat the keeper!)
    const dxk = Math.abs(b.x - keeper.x);
    const dzk = Math.abs(b.z - keeper.z);
    const keeperReachZ = keeper.diveTimer > 0 && keeper.diveDir !== 0 ? 0.96 : 0.72;
    const keeperReachY = keeper.diveTimer > 0 && keeper.diveDir !== 0 ? 1.88 : 2.02;
    if (dxk < 0.95 && dzk < keeperReachZ && b.y < keeperReachY && b.vx > 0 && b.x < halfLength + 0.15) {
      b.vx = -Math.max(4.5, Math.abs(b.vx) * 0.45);
      b.vz += (b.z - keeper.z) * 4.5;
      b.vy = Math.max(1.8, Math.abs(b.vy) * 0.5);
      finishShootoutKick(state, 'saved', events);
      return;
    }

    // Check goal scored
    if (
      b.x > halfLength + BALL_RADIUS * 0.5 &&
      Math.abs(b.z) < GOAL_HALF_WIDTH - 0.08 &&
      b.y < GOAL_HEIGHT - 0.08
    ) {
      finishShootoutKick(state, 'goal', events);
      return;
    }

    // Out wide/over or timeout
    if (so.timer <= 0 || (b.x > halfLength - 0.1 && (Math.abs(b.z) >= GOAL_HALF_WIDTH - 0.08 || b.y >= GOAL_HEIGHT - 0.08))) {
      finishShootoutKick(state, 'miss', events);
    }
    return;
  }

  // 'result' sub-phase
  so.timer -= dt;
  stepBallPhysics(state, dt, events, false);
  if (so.timer <= 0) {
    const winner = isShootoutDecided(so);
    if (winner) {
      so.winner = winner;
      state.phase = 'fulltime';
      events.push({ type: 'fulltime', x: 0, y: 1, z: 0, intensity: 1 });
    } else {
      const nextTeam: Team = so.kickingTeam === 'home' ? 'away' : 'home';
      if (nextTeam === 'home') so.round++;
      setupShootoutKick(state, nextTeam);
    }
  }
}
