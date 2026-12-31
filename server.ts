import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  DEFAULT_MATCH_DURATION,
  FIXED_DT,
  applyMatchFormat,
  createInitialMatchState,
  emptyInput,
  getMaxPlayersForFormat,
  getTeamSlotIndices,
  resetMatch,
  resetPositionsForKickoff,
  stepMatchSimulation,
} from './shared/physics.ts';
import type {
  AiDifficulty,
  ClientToServerMessage,
  MatchFormat,
  MatchState,
  PlayerInput,
  RoomMemberInfo,
  RoomSummary,
  ServerToClientMessage,
  SimEvent,
  Team,
} from './shared/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_ROOMS = 80;
const MAX_MESSAGES_PER_SEC = 120;

function sanitizeFormat(raw: unknown): MatchFormat {
  if (raw === '1v1' || raw === '2v2' || raw === '3v3') return raw;
  return '1v1';
}

function maxPerTeam(format: MatchFormat): number {
  if (format === '1v1') return 1;
  if (format === '2v2') return 2;
  return 3;
}

interface ConnectedClient {
  id: string;
  token: string;
  name: string;
  ws: WebSocket;
  roomCode: string | null;
  msgCount: number;
  msgWindowStart: number;
}

interface RoomMember {
  clientId: string;
  token: string;
  name: string;
  team: Team;
  slotIndex: number;
  connected: boolean;
  disconnectedAt: number | null;
  input: PlayerInput;
  pendingPass: boolean;
  pendingLob: boolean;
  pendingTackle: boolean;
  pendingShootRelease: number | null;
}

interface GameRoom {
  code: string;
  hostId: string;
  state: MatchState;
  members: Map<string, RoomMember>;
  aiFill: boolean;
  createdAt: number;
  lastBroadcastTick: number;
  eventQueue: SimEvent[];
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, GameRoom>();

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Player';
}

function sanitizeCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function clampFinite(v: unknown, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return v < min ? min : v > max ? max : v;
}

function send(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function toRoomSummary(room: GameRoom): RoomSummary {
  const members: RoomMemberInfo[] = Array.from(room.members.values()).map((m) => ({
    clientId: m.clientId,
    name: m.name,
    team: m.team,
    slotIndex: m.slotIndex,
    connected: m.connected,
  }));
  return {
    code: room.code,
    hostId: room.hostId,
    members,
    phase: room.state.phase,
    homeScore: room.state.homeScore,
    awayScore: room.state.awayScore,
    timeRemaining: Math.ceil(room.state.timeRemaining),
    matchDuration: room.state.matchDuration,
    maxPlayers: getMaxPlayersForFormat(room.state.format),
    format: room.state.format,
    aiFill: room.aiFill,
    difficulty: room.state.difficulty,
  };
}

function broadcastRoom(room: GameRoom, msg: ServerToClientMessage): void {
  const payload = JSON.stringify(msg);
  for (const member of room.members.values()) {
    const client = clients.get(member.clientId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function assignSlotsToMatch(room: GameRoom): void {
  // Ensure active flags match current format
  applyMatchFormat(room.state, room.state.format);

  // Reset all players to AI first
  for (const p of room.state.players) {
    p.isBot = true;
    p.controllerId = null;
  }

  // Assign human members strictly within active slots for their team & format
  for (const m of room.members.values()) {
    const validSlots = getTeamSlotIndices(room.state.format, m.team);
    let targetSlot = validSlots.includes(m.slotIndex) ? m.slotIndex : validSlots[0];
    const existing = room.state.players[targetSlot];
    if (!existing.isBot && existing.controllerId !== m.clientId) {
      const alt = validSlots.find((s) => room.state.players[s].isBot);
      if (alt !== undefined) targetSlot = alt;
    }
    m.slotIndex = targetSlot;
    const p = room.state.players[targetSlot];
    p.isBot = false;
    p.controllerId = m.clientId;
    p.name = m.name;
  }
}

function pickTeamForNewMember(room: GameRoom): Team {
  let home = 0;
  let away = 0;
  for (const m of room.members.values()) {
    if (m.team === 'home') home++;
    else away++;
  }
  return home <= away ? 'home' : 'away';
}

function createRoomForClient(client: ConnectedClient, msg: ClientToServerMessage): GameRoom | null {
  if (rooms.size >= MAX_ROOMS) {
    send(client.ws, { type: 'room:error', error: 'Server room capacity reached. Try again shortly.' });
    return null;
  }

  leaveCurrentRoom(client);

  let code = generateCode();
  while (rooms.has(code)) code = generateCode();

  const duration = [120, 180, 300].includes(Number(msg.matchDuration))
    ? Number(msg.matchDuration)
    : DEFAULT_MATCH_DURATION;
  const difficulty: AiDifficulty =
    msg.difficulty === 'casual' || msg.difficulty === 'elite' ? msg.difficulty : 'pro';

  const format = sanitizeFormat(msg.format);
  const state = createInitialMatchState('online', difficulty, duration, format);
  const room: GameRoom = {
    code,
    hostId: client.id,
    state,
    members: new Map(),
    aiFill: msg.aiFill !== false,
    createdAt: Date.now(),
    lastBroadcastTick: 0,
    eventQueue: [],
  };

  const member: RoomMember = {
    clientId: client.id,
    token: client.token,
    name: client.name,
    team: 'home',
    slotIndex: 0,
    connected: true,
    disconnectedAt: null,
    input: emptyInput(),
    pendingPass: false,
    pendingLob: false,
    pendingTackle: false,
    pendingShootRelease: null,
  };

  room.members.set(client.id, member);
  rooms.set(code, room);
  client.roomCode = code;
  assignSlotsToMatch(room);

  send(client.ws, {
    type: 'room:joined',
    clientId: client.id,
    room: toRoomSummary(room),
    state: room.state,
  });

  return room;
}

function joinRoomForClient(client: ConnectedClient, code: string, reconnectToken?: string): boolean {
  const room = rooms.get(code);
  if (!room) {
    send(client.ws, { type: 'room:error', error: `Room "${code}" was not found.` });
    return false;
  }

  // Reconnection path
  if (reconnectToken) {
    for (const [oldId, member] of room.members.entries()) {
      if (member.token === reconnectToken) {
        leaveCurrentRoom(client);
        room.members.delete(oldId);
        member.clientId = client.id;
        member.connected = true;
        member.disconnectedAt = null;
        member.name = client.name;
        room.members.set(client.id, member);
        if (room.hostId === oldId) room.hostId = client.id;
        client.roomCode = code;
        assignSlotsToMatch(room);

        send(client.ws, {
          type: 'room:joined',
          clientId: client.id,
          room: toRoomSummary(room),
          state: room.state,
        });
        broadcastRoom(room, { type: 'room:updated', room: toRoomSummary(room) });
        return true;
      }
    }
  }

  if (room.members.size >= getMaxPlayersForFormat(room.state.format)) {
    send(client.ws, { type: 'room:error', error: 'That room is full.' });
    return false;
  }

  leaveCurrentRoom(client);

  let team = pickTeamForNewMember(room);
  const teamCap = maxPerTeam(room.state.format);
  const teamCount = Array.from(room.members.values()).filter((m) => m.team === team).length;
  if (teamCount >= teamCap) {
    team = team === 'home' ? 'away' : 'home';
  }
  const teamSlots = getTeamSlotIndices(room.state.format, team);
  const member: RoomMember = {
    clientId: client.id,
    token: client.token,
    name: client.name,
    team,
    slotIndex: teamSlots[0],
    connected: true,
    disconnectedAt: null,
    input: emptyInput(),
    pendingPass: false,
    pendingLob: false,
    pendingTackle: false,
    pendingShootRelease: null,
  };

  room.members.set(client.id, member);
  client.roomCode = code;
  assignSlotsToMatch(room);

  send(client.ws, {
    type: 'room:joined',
    clientId: client.id,
    room: toRoomSummary(room),
    state: room.state,
  });
  broadcastRoom(room, { type: 'room:updated', room: toRoomSummary(room) });
  return true;
}

function leaveCurrentRoom(client: ConnectedClient, permanent = true): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const member = room.members.get(client.id);
  if (!member) return;

  if (permanent) {
    room.members.delete(client.id);
    if (room.hostId === client.id) {
      const next = room.members.values().next().value;
      if (next) room.hostId = next.clientId;
    }
  } else {
    member.connected = false;
    member.disconnectedAt = Date.now();
    member.input = emptyInput();
  }

  assignSlotsToMatch(room);

  if (room.members.size === 0) {
    rooms.delete(room.code);
  } else {
    broadcastRoom(room, { type: 'room:updated', room: toRoomSummary(room) });
  }
}

function handleMessage(client: ConnectedClient, rawData: WebSocket.RawData): void {
  const now = Date.now();
  if (now - client.msgWindowStart > 1000) {
    client.msgWindowStart = now;
    client.msgCount = 0;
  }
  client.msgCount++;
  if (client.msgCount > MAX_MESSAGES_PER_SEC) {
    return;
  }

  let msg: ClientToServerMessage;
  try {
    const parsed = JSON.parse(rawData.toString());
    if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') return;
    msg = parsed as ClientToServerMessage;
  } catch {
    return;
  }

  if (msg.name !== undefined) {
    client.name = sanitizeName(msg.name);
  }

  switch (msg.type) {
    case 'ping': {
      send(client.ws, { type: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : now });
      break;
    }
    case 'room:create': {
      createRoomForClient(client, msg);
      break;
    }
    case 'room:join': {
      const code = sanitizeCode(msg.code);
      if (code.length !== 6) {
        send(client.ws, { type: 'room:error', error: 'Enter a valid 6-character room code.' });
        return;
      }
      joinRoomForClient(client, code, typeof msg.token === 'string' ? msg.token : undefined);
      break;
    }
    case 'room:quick': {
      const desiredFormat = msg.format ? sanitizeFormat(msg.format) : null;
      // Prefer open lobby matching desired format, then any open room with space
      let found: GameRoom | null = null;
      for (const room of rooms.values()) {
        const cap = getMaxPlayersForFormat(room.state.format);
        if (
          room.members.size < cap &&
          room.state.phase === 'lobby' &&
          (!desiredFormat || room.state.format === desiredFormat)
        ) {
          found = room;
          break;
        }
      }
      if (!found) {
        for (const room of rooms.values()) {
          const cap = getMaxPlayersForFormat(room.state.format);
          if (room.members.size < cap && room.state.phase !== 'fulltime' && (!desiredFormat || room.state.format === desiredFormat)) {
            found = room;
            break;
          }
        }
      }
      if (found) {
        joinRoomForClient(client, found.code);
      } else {
        createRoomForClient(client, { ...msg, type: 'room:create', format: desiredFormat ?? '2v2' });
      }
      break;
    }
    case 'room:leave': {
      leaveCurrentRoom(client, true);
      send(client.ws, { type: 'room:left' });
      break;
    }
    case 'room:switch_team': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const member = room.members.get(client.id);
      if (!member) return;
      const desiredTeam: Team = msg.team === 'away' ? 'away' : msg.team === 'home' ? 'home' : member.team === 'home' ? 'away' : 'home';
      const countOnDesired = Array.from(room.members.values()).filter((m) => m.team === desiredTeam).length;
      if (countOnDesired < maxPerTeam(room.state.format)) {
        member.team = desiredTeam;
        member.slotIndex = getTeamSlotIndices(room.state.format, desiredTeam)[0];
        assignSlotsToMatch(room);
        broadcastRoom(room, { type: 'room:updated', room: toRoomSummary(room) });
      } else {
        send(client.ws, { type: 'room:error', error: 'That team is already full.' });
      }
      break;
    }
    case 'room:switch_slot': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const member = room.members.get(client.id);
      if (!member) return;
      const teamSlots = getTeamSlotIndices(room.state.format, member.team);
      const otherSlot = teamSlots.find((s) => s !== member.slotIndex && room.state.players[s].isBot);
      if (otherSlot !== undefined) {
        member.slotIndex = otherSlot;
        assignSlotsToMatch(room);
        broadcastRoom(room, { type: 'room:updated', room: toRoomSummary(room) });
      }
      break;
    }
    case 'room:settings': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || room.hostId !== client.id) return;
      if (typeof msg.aiFill === 'boolean') room.aiFill = msg.aiFill;
      if (msg.difficulty === 'casual' || msg.difficulty === 'pro' || msg.difficulty === 'elite') {
        room.state.difficulty = msg.difficulty;
      }
      if (typeof msg.matchDuration === 'number' && [120, 180, 300].includes(msg.matchDuration)) {
        room.state.matchDuration = msg.matchDuration;
        if (room.state.phase === 'lobby') room.state.timeRemaining = msg.matchDuration;
      }
      if (msg.format === '1v1' || msg.format === '2v2' || msg.format === '3v3') {
        const newCap = getMaxPlayersForFormat(msg.format);
        if (room.members.size > newCap) {
          send(client.ws, {
            type: 'room:error',
            error: `Cannot switch to ${msg.format} with ${room.members.size} players in the room.`,
          });
          return;
        }
        room.state.format = msg.format;
        // Rebalance teams cleanly if a team exceeds new cap
        const capPerTeam = maxPerTeam(msg.format);
        const list = Array.from(room.members.values());
        let hCount = 0;
        let aCount = 0;
        for (const m of list) {
          if (m.team === 'home') {
            if (hCount < capPerTeam) hCount++;
            else {
              m.team = 'away';
              aCount++;
            }
          } else {
            if (aCount < capPerTeam) aCount++;
            else {
              m.team = 'home';
              hCount++;
            }
          }
          m.slotIndex = getTeamSlotIndices(msg.format, m.team)[0];
        }
        assignSlotsToMatch(room);
        if (room.state.phase === 'lobby') {
          resetPositionsForKickoff(room.state, 'home');
        }
      }
      broadcastRoom(room, { type: 'room:updated', room: toRoomSummary(room) });
      break;
    }
    case 'room:start':
    case 'room:rematch': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || room.hostId !== client.id) return;
      assignSlotsToMatch(room);
      resetMatch(room.state);
      room.eventQueue.push({ type: 'whistle', x: 0, y: 1, z: 0, intensity: 0.85 });
      broadcastRoom(room, { type: 'room:updated', room: toRoomSummary(room) });
      broadcastRoom(room, { type: 'state', state: room.state });
      break;
    }
    case 'input': {
      if (!client.roomCode || !msg.input) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const member = room.members.get(client.id);
      if (!member) return;
      const raw = msg.input;
      member.input.moveX = clampFinite(raw.moveX, -1, 1);
      member.input.moveZ = clampFinite(raw.moveZ, -1, 1);
      member.input.sprint = Boolean(raw.sprint);
      member.input.shootHeld = Boolean(raw.shootHeld);
      member.input.curl = clampFinite(raw.curl, -1, 1);
      // Latch edge-triggered actions so taps are never lost between physics ticks
      if (raw.passPressed) member.pendingPass = true;
      if (raw.lobPressed) member.pendingLob = true;
      if (raw.tacklePressed) member.pendingTackle = true;
      if (typeof raw.shootRelease === 'number' && Number.isFinite(raw.shootRelease)) {
        member.pendingShootRelease = clampFinite(raw.shootRelease, 0.12, 1);
      }
      break;
    }
  }
}

// Fixed 60Hz authoritative server physics loop
const TICK_MS = 1000 / 60;
let accumulator = 0;
let lastLoopTime = Date.now();

setInterval(() => {
  const now = Date.now();
  const elapsed = Math.min((now - lastLoopTime) / 1000, 0.05);
  lastLoopTime = now;
  accumulator += elapsed;

  while (accumulator >= FIXED_DT) {
    accumulator -= FIXED_DT;
    for (const room of rooms.values()) {
      // Remove disconnected members past 25s grace period
      let removed = false;
      for (const [id, m] of room.members.entries()) {
        if (!m.connected && m.disconnectedAt && now - m.disconnectedAt > 25000) {
          room.members.delete(id);
          removed = true;
          if (room.hostId === id) {
            const next = room.members.values().next().value;
            if (next) room.hostId = next.clientId;
          }
        }
      }
      if (removed) {
        if (room.members.size === 0) {
          rooms.delete(room.code);
          continue;
        }
        assignSlotsToMatch(room);
        broadcastRoom(room, { type: 'room:updated', room: toRoomSummary(room) });
      }

      if (room.state.phase === 'lobby') continue;

      const humanInputs: Record<string, PlayerInput> = {};
      for (const m of room.members.values()) {
        humanInputs[m.clientId] = {
          moveX: m.input.moveX,
          moveZ: m.input.moveZ,
          sprint: m.input.sprint,
          shootHeld: m.input.shootHeld,
          curl: m.input.curl,
          passPressed: m.pendingPass,
          lobPressed: m.pendingLob,
          tacklePressed: m.pendingTackle,
          shootRelease: m.pendingShootRelease ?? undefined,
        };
        m.pendingPass = false;
        m.pendingLob = false;
        m.pendingTackle = false;
        m.pendingShootRelease = null;
      }

      const events = stepMatchSimulation(room.state, humanInputs, FIXED_DT);
      if (events.length > 0) {
        room.eventQueue.push(...events);
      }

      // Broadcast state at 20Hz (every 3 ticks) or immediately on goal/phase events
      const urgent = events.some((e) => e.type === 'goal' || e.type === 'fulltime' || e.type === 'whistle');
      if (urgent || room.state.tick - room.lastBroadcastTick >= 3) {
        room.lastBroadcastTick = room.state.tick;
        broadcastRoom(room, { type: 'state', state: room.state });
        if (room.eventQueue.length > 0) {
          broadcastRoom(room, { type: 'events', events: room.eventQueue });
          room.eventQueue = [];
        }
      }
    }
  }
}, TICK_MS);

function isOriginAllowed(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
    const host = (forwardedHost || req.headers.host || '').split(':')[0].toLowerCase();
    const originHost = parsed.hostname.toLowerCase();
    if (!host) return true;
    if (originHost === host) return true;
    if (originHost === 'localhost' || originHost === '127.0.0.1') return true;
    return false;
  } catch {
    return false;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, players: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const openRooms = Array.from(rooms.values())
      .filter((r) => r.members.size < getMaxPlayersForFormat(r.state.format) && r.state.phase !== 'fulltime')
      .slice(0, 12)
      .map((r) => ({
        code: r.code,
        players: r.members.size,
        maxPlayers: getMaxPlayersForFormat(r.state.format),
        format: r.state.format,
        phase: r.state.phase,
        difficulty: r.state.difficulty,
      }));
    res.json({ rooms: openRooms });
  });

  const server = http.createServer(app);

  // Real WebSocket server sharing port 3000 with Express
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 4096,
    verifyClient: ({ req }, cb) => {
      if (!isOriginAllowed(req)) {
        cb(false, 403, 'Origin not allowed');
        return;
      }
      cb(true);
    },
  });

  wss.on('connection', (ws) => {
    const client: ConnectedClient = {
      id: generateId('c'),
      token: generateId('t'),
      name: 'Player',
      ws,
      roomCode: null,
      msgCount: 0,
      msgWindowStart: Date.now(),
    };
    clients.set(client.id, client);

    send(ws, { type: 'welcome', clientId: client.id, token: client.token });

    ws.on('message', (data) => {
      handleMessage(client, data);
    });

    ws.on('close', () => {
      leaveCurrentRoom(client, false);
      clients.delete(client.id);
    });

    ws.on('error', () => {
      leaveCurrentRoom(client, false);
      clients.delete(client.id);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, __dirname.endsWith('dist') ? '.' : 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PITCHLINE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
