import {
  getCompetitionPreset,
  getCompetitionSeason,
  type CompetitionId,
  type CompetitionPreset,
  type TournamentFormatType,
} from './competitions.ts';

export type TournamentMode = 'ai' | 'local2p';
export type TournamentSize = 4 | 8 | 16 | 32;
export type TournamentTeamSize = 1 | 2; // 1 = 1v1 + AI GK, 2 = 2v2 + AI GK
export type MatchStage = 'group' | 'knockout' | 'league';

export interface TournamentTeam {
  id: string;
  name: string;
  tag?: string;
  colorHex: string;
  secondaryHex?: string;
  logoUrl?: string;
  isHuman: boolean;
  rating?: number;
  groupId?: string;
}

export interface TournamentMatch {
  id: string;
  stage: MatchStage;
  groupId?: string;
  roundIndex: number; // group: 0..2, league: 0..37, knockout: 0..totalKoRounds-1
  matchIndex: number;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homePen: number | null;
  awayPen: number | null;
  winnerId: string | null;
  nextMatchId: string | null;
  nextSlot: 'home' | 'away' | null;
  played: boolean;
}

export interface StandingRow {
  team: TournamentTeam;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  form: ('W' | 'D' | 'L')[];
}

export interface TournamentState {
  id: string;
  competitionId: CompetitionId;
  season?: string;
  teamKind?: 'national' | 'club';
  formatType: TournamentFormatType;
  name: string;
  accentHex?: string;
  mode: TournamentMode;
  size: number;
  teamSize: TournamentTeamSize;
  matchDuration: number; // seconds
  teams: TournamentTeam[];
  matches: TournamentMatch[];
  totalRounds: number; // knockout rounds for knockout/group_knockout, or total matchdays for league
  groupIds?: string[];
  advancePerGroup?: number;
  bestThirdCount?: number;
  knockoutSeeded?: boolean;
  championId: string | null;
  createdAt: number;
  updatedAt?: number;
}

const STORAGE_KEY = 'pl_tournament_v2';
const LEGACY_STORAGE_KEY = 'pl_tournament_v1';
const SAVED_LIST_KEY = 'pl_tournaments_list_v1';
const ACTIVE_ID_KEY = 'pl_tournament_active_id_v1';

const CLUB_NAMES = [
  'Sói Đỏ', 'Ưng Xanh', 'Mặt Trời FC', 'Metro United',
  'Sao Bắc', 'Đỉnh Thép', 'Apex City', 'Cảng SC',
  'Tiên Phong', 'Tro Tàn FC', 'Atlas Club', 'Trăng Khuyết',
  'Bão XI', 'Khúc Sông', 'Đỉnh Cao', 'Vương Miện FC',
  'Chim Ưng SC', 'Tundra FC', 'Summit XI', 'Vua Cảng',
  'Đá Hoa Cương', 'Titan SC', 'Sóng Ngầm', 'Nghệ Tây FC',
  'Cobalt XI', 'Hắc Ngọc', 'Than Hồng FC', 'Hải Đăng SC',
  'Silverado', 'Delta FC', 'Bắc Cực Quang', 'Chân Trời XI',
];

const CLUB_COLORS = [
  '#dc2626', '#2563eb', '#d97706', '#059669',
  '#7c3aed', '#db2777', '#0891b2', '#ea580c',
  '#65a30d', '#4f46e5', '#0d9488', '#e11d48',
];

const GROUP_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

export function createDefaultTeams(size: TournamentSize, mode: TournamentMode): TournamentTeam[] {
  return Array.from({ length: size }, (_, i) => ({
    id: `t_${i}`,
    name: i === 0 && mode === 'ai' ? 'Đội của bạn' : CLUB_NAMES[i % CLUB_NAMES.length],
    colorHex: CLUB_COLORS[i % CLUB_COLORS.length],
    isHuman: mode === 'local2p' ? true : i === 0,
    rating: 78 + (i % 5) * 3,
  }));
}

export function getShortTag(name: string, fallbackTag?: string): string {
  if (fallbackTag) return fallbackTag.slice(0, 3).toUpperCase();
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  return (normalized.slice(0, 3) || 'TM').padEnd(2, ' ');
}

export function getKnockoutRoundLabel(roundIndex: number, totalRounds: number): string {
  const fromEnd = totalRounds - 1 - roundIndex;
  if (fromEnd === 0) return 'Chung kết';
  if (fromEnd === 1) return 'Bán kết';
  if (fromEnd === 2) return 'Tứ kết';
  if (fromEnd === 3) return 'Vòng 1/8';
  return 'Vòng 1/16';
}

export function getMatchStageLabel(cup: TournamentState, match: TournamentMatch): string {
  if (match.stage === 'league') {
    return `Vòng ${match.roundIndex + 1}`;
  }
  if (match.stage === 'group') {
    return `Bảng ${match.groupId ?? '?'} · Lượt ${match.roundIndex + 1}`;
  }
  return getKnockoutRoundLabel(match.roundIndex, cup.totalRounds);
}

export function getRoundLabel(roundIndex: number, totalRounds: number): string {
  return getKnockoutRoundLabel(roundIndex, totalRounds);
}

export function matchAllowsDraw(match: TournamentMatch): boolean {
  return match.stage === 'group' || match.stage === 'league';
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Classic circle round-robin algorithm.
 * Guarantees every pair meets once (or twice home/away if doubleLeg=true)
 * and every team plays once per round.
 */
function buildRoundRobinSchedule(
  teamIds: string[],
  doubleLeg: boolean,
): { roundIndex: number; homeTeamId: string; awayTeamId: string }[] {
  const list = [...teamIds];
  if (list.length % 2 === 1) list.push('__BYE__');
  const n = list.length;
  const numRounds = n - 1;
  const half = n / 2;
  const fixtures: { roundIndex: number; homeTeamId: string; awayTeamId: string }[] = [];

  for (let r = 0; r < numRounds; r++) {
    for (let i = 0; i < half; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a === '__BYE__' || b === '__BYE__') continue;
      // Alternate home/away cleanly for balanced schedules
      const swap = (r + i) % 2 === 1;
      fixtures.push({
        roundIndex: r,
        homeTeamId: swap ? b : a,
        awayTeamId: swap ? a : b,
      });
    }
    // Rotate all except index 0
    const last = list.pop()!;
    list.splice(1, 0, last);
  }

  if (doubleLeg) {
    const secondLeg = fixtures.map((f) => ({
      roundIndex: f.roundIndex + numRounds,
      homeTeamId: f.awayTeamId,
      awayTeamId: f.homeTeamId,
    }));
    fixtures.push(...secondLeg);
  }

  return fixtures;
}

function buildEmptyKnockoutBracket(koTeamCount: number): {
  matches: TournamentMatch[];
  totalKoRounds: number;
} {
  const totalKoRounds = Math.log2(koTeamCount);
  const matches: TournamentMatch[] = [];
  const roundIds: string[][] = [];

  for (let r = 0; r < totalKoRounds; r++) {
    const count = koTeamCount / Math.pow(2, r + 1);
    const ids: string[] = [];
    for (let m = 0; m < count; m++) {
      const id = `ko_r${r}_m${m}`;
      ids.push(id);
      matches.push({
        id,
        stage: 'knockout',
        roundIndex: r,
        matchIndex: m,
        homeTeamId: null,
        awayTeamId: null,
        homeScore: null,
        awayScore: null,
        homePen: null,
        awayPen: null,
        winnerId: null,
        nextMatchId: null,
        nextSlot: null,
        played: false,
      });
    }
    roundIds.push(ids);
  }

  for (let r = 0; r < totalKoRounds - 1; r++) {
    const cur = roundIds[r];
    for (let m = 0; m < cur.length; m++) {
      const match = matches.find((x) => x.id === cur[m])!;
      match.nextMatchId = roundIds[r + 1][Math.floor(m / 2)];
      match.nextSlot = m % 2 === 0 ? 'home' : 'away';
    }
  }

  return { matches, totalKoRounds };
}

export function createPresetTournament(opts: {
  competitionId: Exclude<CompetitionId, 'custom'>;
  seasonId?: string;
  selectedTeamIndex: number;
  mode: TournamentMode;
  teamSize: TournamentTeamSize;
  matchDuration: number;
}): TournamentState {
  const preset = getCompetitionPreset(opts.competitionId);
  if (!preset) {
    throw new Error(`Unknown competition: ${opts.competitionId}`);
  }
  return buildFromPreset(preset, opts);
}

function buildFromPreset(
  preset: CompetitionPreset,
  opts: {
    seasonId?: string;
    selectedTeamIndex: number;
    mode: TournamentMode;
    teamSize: TournamentTeamSize;
    matchDuration: number;
  },
): TournamentState {
  const season = getCompetitionSeason(preset, opts.seasonId);
  const selectedIdx = Math.max(0, Math.min(season.teams.length - 1, opts.selectedTeamIndex));
  const teams: TournamentTeam[] = season.teams.map((t, i) => ({
    id: `t_${i}`,
    name: t.name,
    tag: t.tag,
    colorHex: t.colorHex,
    secondaryHex: t.secondaryHex,
    logoUrl: t.logoUrl,
    rating: t.rating,
    isHuman: opts.mode === 'local2p' ? true : i === selectedIdx,
  }));
  const fullName = `${preset.name} ${season.id}`;

  if (preset.formatType === 'league') {
    const shuffled = shuffle(teams).map((t) => t.id);
    const rr = buildRoundRobinSchedule(shuffled, Boolean(preset.doubleLeg));
    const perRoundCount: Record<number, number> = {};
    const matches: TournamentMatch[] = rr.map((f) => {
      const idx = perRoundCount[f.roundIndex] ?? 0;
      perRoundCount[f.roundIndex] = idx + 1;
      return {
        id: `lg_r${f.roundIndex}_m${idx}`,
        stage: 'league',
        roundIndex: f.roundIndex,
        matchIndex: idx,
        homeTeamId: f.homeTeamId,
        awayTeamId: f.awayTeamId,
        homeScore: null,
        awayScore: null,
        homePen: null,
        awayPen: null,
        winnerId: null,
        nextMatchId: null,
        nextSlot: null,
        played: false,
      };
    });
    const totalRounds = (teams.length - 1) * (preset.doubleLeg ? 2 : 1);
    return {
      id: `cup_${Date.now().toString(36)}`,
      competitionId: preset.id,
      season: season.id,
      teamKind: preset.kind,
      formatType: 'league',
      name: fullName,
      accentHex: preset.accentHex,
      mode: opts.mode,
      size: teams.length,
      teamSize: opts.teamSize,
      matchDuration: opts.matchDuration,
      teams,
      matches,
      totalRounds,
      championId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  // Group + Knockout format (World Cup, EURO, Asian Cup, Champions League)
  const groupCount = season.groupCount ?? preset.groupCount ?? 8;
  const advancePerGroup = season.advancePerGroup ?? preset.advancePerGroup ?? 2;
  const bestThirdCount = season.bestThirdCount ?? preset.bestThirdCount ?? 0;
  const groupIds = GROUP_LABELS.slice(0, groupCount);

  // Seeded pot draw so giants are distributed realistically across groups!
  const sortedByRating = [...teams].sort((a, b) => (b.rating ?? 80) - (a.rating ?? 80));
  const pots: TournamentTeam[][] = [];
  for (let p = 0; p < 4; p++) {
    pots.push(shuffle(sortedByRating.slice(p * groupCount, (p + 1) * groupCount)));
  }

  const groupMatches: TournamentMatch[] = [];
  for (let g = 0; g < groupCount; g++) {
    const groupId = groupIds[g];
    const members = pots.map((pot) => pot[g]).filter(Boolean);
    for (const m of members) {
      m.groupId = groupId;
    }
    const rr = buildRoundRobinSchedule(
      members.map((m) => m.id),
      false,
    );
    const perRoundCount: Record<number, number> = {};
    for (const f of rr) {
      const idx = perRoundCount[f.roundIndex] ?? 0;
      perRoundCount[f.roundIndex] = idx + 1;
      groupMatches.push({
        id: `grp_${groupId}_r${f.roundIndex}_m${idx}`,
        stage: 'group',
        groupId,
        roundIndex: f.roundIndex,
        matchIndex: idx,
        homeTeamId: f.homeTeamId,
        awayTeamId: f.awayTeamId,
        homeScore: null,
        awayScore: null,
        homePen: null,
        awayPen: null,
        winnerId: null,
        nextMatchId: null,
        nextSlot: null,
        played: false,
      });
    }
  }

  // 48-team World Cup 2026 enters Round of 32 (12×2 + 8 best 3rds = 32); others enter Round of 16 (16)
  const rawKoCount = groupCount * advancePerGroup + bestThirdCount;
  const koSize = rawKoCount > 16 ? 32 : 16;
  const { matches: koMatches, totalKoRounds } = buildEmptyKnockoutBracket(koSize);

  return {
    id: `cup_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    competitionId: preset.id,
    season: season.id,
    teamKind: preset.kind,
    formatType: 'group_knockout',
    name: fullName,
    accentHex: preset.accentHex,
    mode: opts.mode,
    size: teams.length,
    teamSize: opts.teamSize,
    matchDuration: opts.matchDuration,
    teams,
    matches: [...groupMatches, ...koMatches],
    totalRounds: totalKoRounds,
    groupIds,
    advancePerGroup,
    bestThirdCount,
    knockoutSeeded: false,
    championId: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function createTournament(opts: {
  name: string;
  mode: TournamentMode;
  size: TournamentSize;
  teamSize: TournamentTeamSize;
  matchDuration: number;
  teamNames: string[];
  randomizeDraw?: boolean;
}): TournamentState {
  const baseTeams: TournamentTeam[] = opts.teamNames.slice(0, opts.size).map((raw, i) => {
    const trimmed = raw.trim().slice(0, 18);
    return {
      id: `t_${i}`,
      name: trimmed || CLUB_NAMES[i % CLUB_NAMES.length],
      colorHex: CLUB_COLORS[i % CLUB_COLORS.length],
      isHuman: opts.mode === 'local2p' ? true : i === 0,
      rating: 80,
    };
  });

  const draw = opts.randomizeDraw !== false ? shuffle(baseTeams) : baseTeams;
  const { matches, totalKoRounds } = buildEmptyKnockoutBracket(opts.size);

  const firstRound = matches.filter((m) => m.roundIndex === 0);
  for (let i = 0; i < firstRound.length; i++) {
    firstRound[i].homeTeamId = draw[i * 2]?.id ?? null;
    firstRound[i].awayTeamId = draw[i * 2 + 1]?.id ?? null;
  }

  return {
    id: `cup_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    competitionId: 'custom',
    formatType: 'knockout',
    name: opts.name.trim().slice(0, 28) || 'Cúp Pitchline',
    accentHex: '#f59e0b',
    mode: opts.mode,
    size: opts.size,
    teamSize: opts.teamSize,
    matchDuration: opts.matchDuration,
    teams: baseTeams,
    matches,
    totalRounds: totalKoRounds,
    knockoutSeeded: true,
    championId: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function sortStandings(rows: StandingRow[]): StandingRow[] {
  return rows.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.team.name.localeCompare(b.team.name, 'vi');
  });
}

export function computeStandings(
  cup: TournamentState,
  groupId?: string,
): StandingRow[] {
  const relevantTeams = groupId
    ? cup.teams.filter((t) => t.groupId === groupId)
    : cup.teams;
  const map = new Map<string, StandingRow>();
  for (const team of relevantTeams) {
    map.set(team.id, {
      team,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      pts: 0,
      form: [],
    });
  }

  const stageFilter: MatchStage = groupId ? 'group' : 'league';
  const relevantMatches = cup.matches
    .filter(
      (m) =>
        m.stage === stageFilter &&
        m.played &&
        (!groupId || m.groupId === groupId) &&
        m.homeTeamId &&
        m.awayTeamId &&
        m.homeScore !== null &&
        m.awayScore !== null,
    )
    .sort((a, b) => a.roundIndex - b.roundIndex || a.matchIndex - b.matchIndex);

  for (const m of relevantMatches) {
    const h = map.get(m.homeTeamId!);
    const a = map.get(m.awayTeamId!);
    if (!h || !a) continue;
    const hs = m.homeScore!;
    const as = m.awayScore!;
    h.played++;
    a.played++;
    h.gf += hs;
    h.ga += as;
    a.gf += as;
    a.ga += hs;
    if (hs > as) {
      h.won++;
      h.pts += 3;
      h.form.push('W');
      a.lost++;
      a.form.push('L');
    } else if (as > hs) {
      a.won++;
      a.pts += 3;
      a.form.push('W');
      h.lost++;
      h.form.push('L');
    } else {
      h.drawn++;
      h.pts += 1;
      h.form.push('D');
      a.drawn++;
      a.pts += 1;
      a.form.push('D');
    }
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    gd: r.gf - r.ga,
    form: r.form.slice(-5),
  }));
  return sortStandings(rows);
}

export function getBestThirdPlacedTeamIds(cup: TournamentState): Set<string> {
  const bestThirdCount = cup.bestThirdCount ?? 0;
  if (bestThirdCount <= 0 || !cup.groupIds?.length) return new Set();
  const thirds: StandingRow[] = [];
  for (const gid of cup.groupIds) {
    const table = computeStandings(cup, gid);
    if (table[2]) thirds.push(table[2]);
  }
  sortStandings(thirds);
  return new Set(thirds.slice(0, bestThirdCount).map((r) => r.team.id));
}

export function isGroupStageComplete(cup: TournamentState): boolean {
  if (cup.formatType !== 'group_knockout') return true;
  const grpMatches = cup.matches.filter((m) => m.stage === 'group');
  return grpMatches.length > 0 && grpMatches.every((m) => m.played);
}

function maybeAdvanceGroupToKnockout(cup: TournamentState): TournamentState {
  if (cup.formatType !== 'group_knockout' || cup.knockoutSeeded || !cup.groupIds) return cup;
  if (!isGroupStageComplete(cup)) return cup;

  const tables = cup.groupIds.map((gid) => ({
    gid,
    rows: computeStandings(cup, gid),
  }));

  const r0Matches = cup.matches
    .filter((m) => m.stage === 'knockout' && m.roundIndex === 0)
    .sort((a, b) => a.matchIndex - b.matchIndex);

  let pairs: [string, string][] = [];

  if (tables.length === 12) {
    // FIFA World Cup 2026 (48 teams): 12 group winners + 12 runners-up + 8 best 3rds = 32 teams (Round of 32)
    const bestThirds = sortStandings(tables.map((t) => t.rows[2]).filter(Boolean)).slice(0, 8);
    const get = (g: number, pos: number) => tables[g].rows[pos].team.id;
    pairs = [
      // 8 group winners vs 8 best 3rd-placed teams (opposite order to reward higher-ranked winners)
      [get(0, 0), bestThirds[7].team.id],
      [get(1, 0), bestThirds[6].team.id],
      [get(2, 0), bestThirds[5].team.id],
      [get(3, 0), bestThirds[4].team.id],
      [get(4, 0), bestThirds[3].team.id],
      [get(5, 0), bestThirds[2].team.id],
      [get(6, 0), bestThirds[1].team.id],
      [get(7, 0), bestThirds[0].team.id],
      // Remaining 4 group winners vs 4 runners-up from different groups
      [get(8, 0), get(9, 1)],
      [get(9, 0), get(8, 1)],
      [get(10, 0), get(11, 1)],
      [get(11, 0), get(10, 1)],
      // Remaining 8 runners-up paired across opposite groups
      [get(0, 1), get(3, 1)],
      [get(1, 1), get(2, 1)],
      [get(4, 1), get(7, 1)],
      [get(5, 1), get(6, 1)],
    ];
  } else if (tables.length === 8) {
    // Classic World Cup / Champions League crossover bracket (8 groups × top 2 = 16 teams)
    const get = (g: number, pos: number) => tables[g].rows[pos].team.id;
    pairs = [
      [get(0, 0), get(1, 1)], // A1 vs B2
      [get(2, 0), get(3, 1)], // C1 vs D2
      [get(4, 0), get(5, 1)], // E1 vs F2
      [get(6, 0), get(7, 1)], // G1 vs H2
      [get(1, 0), get(0, 1)], // B1 vs A2
      [get(3, 0), get(2, 1)], // D1 vs C2
      [get(5, 0), get(4, 1)], // F1 vs E2
      [get(7, 0), get(6, 1)], // H1 vs G2
    ];
  } else if (tables.length === 6) {
    // EURO / Asian Cup format: 6 group winners + 6 runners-up + 4 best 3rd-placed teams
    const bestThirds = sortStandings(tables.map((t) => t.rows[2]).filter(Boolean)).slice(0, 4);
    const get = (g: number, pos: number) => tables[g].rows[pos].team.id;
    pairs = [
      [get(0, 0), bestThirds[3].team.id], // A1 vs 3rd
      [get(1, 0), bestThirds[2].team.id], // B1 vs 3rd
      [get(2, 0), bestThirds[1].team.id], // C1 vs 3rd
      [get(3, 0), bestThirds[0].team.id], // D1 vs 3rd
      [get(4, 0), get(3, 1)],             // E1 vs D2
      [get(5, 0), get(2, 1)],             // F1 vs C2
      [get(0, 1), get(1, 1)],             // A2 vs B2
      [get(4, 1), get(5, 1)],             // E2 vs F2
    ];
  }

  for (let i = 0; i < r0Matches.length && i < pairs.length; i++) {
    r0Matches[i].homeTeamId = pairs[i][0];
    r0Matches[i].awayTeamId = pairs[i][1];
  }

  cup.knockoutSeeded = true;
  return cup;
}

function maybeCrownLeagueChampion(cup: TournamentState): void {
  if (cup.formatType !== 'league' || cup.championId) return;
  const allPlayed = cup.matches.every((m) => m.played);
  if (!allPlayed) return;
  const table = computeStandings(cup);
  if (table[0]) {
    cup.championId = table[0].team.id;
  }
}

export function recordMatchResult(
  cup: TournamentState,
  matchId: string,
  homeScore: number,
  awayScore: number,
  homePen: number | null,
  awayPen: number | null,
): TournamentState {
  const next: TournamentState = {
    ...cup,
    matches: cup.matches.map((m) => ({ ...m })),
    updatedAt: Date.now(),
  };
  const match = next.matches.find((m) => m.id === matchId);
  if (!match || !match.homeTeamId || !match.awayTeamId) return cup;

  match.homeScore = homeScore;
  match.awayScore = awayScore;
  match.played = true;

  if (match.stage === 'group' || match.stage === 'league') {
    match.homePen = null;
    match.awayPen = null;
    match.winnerId =
      homeScore > awayScore
        ? match.homeTeamId
        : awayScore > homeScore
          ? match.awayTeamId
          : null; // draw!
    if (match.stage === 'group') {
      maybeAdvanceGroupToKnockout(next);
    } else {
      maybeCrownLeagueChampion(next);
    }
    return next;
  }

  // Knockout stage must produce a winner
  match.homePen = homePen;
  match.awayPen = awayPen;
  let winnerId = match.homeTeamId;
  if (awayScore > homeScore) winnerId = match.awayTeamId;
  else if (awayScore === homeScore) {
    if ((awayPen ?? 0) > (homePen ?? 0)) winnerId = match.awayTeamId;
    else if ((homePen ?? 0) === (awayPen ?? 0)) {
      winnerId = Math.random() < 0.5 ? match.homeTeamId : match.awayTeamId;
    }
  }
  match.winnerId = winnerId;

  if (match.nextMatchId && match.nextSlot) {
    const parent = next.matches.find((m) => m.id === match.nextMatchId);
    if (parent) {
      if (match.nextSlot === 'home') parent.homeTeamId = winnerId;
      else parent.awayTeamId = winnerId;
    }
  } else {
    next.championId = winnerId;
  }

  return next;
}

function sampleGoals(lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L && k < 7);
  return Math.max(0, k - 1);
}

export function simulateAiMatch(cup: TournamentState, matchId: string): TournamentState {
  const match = cup.matches.find((m) => m.id === matchId);
  if (!match || match.played || !match.homeTeamId || !match.awayTeamId) return cup;

  const hTeam = cup.teams.find((t) => t.id === match.homeTeamId);
  const aTeam = cup.teams.find((t) => t.id === match.awayTeamId);
  const hRating = hTeam?.rating ?? 80;
  const aRating = aTeam?.rating ?? 80;
  const diff = (hRating - aRating) / 16;

  // Slight realistic home advantage in leagues
  const homeBoost = match.stage === 'league' ? 0.16 : 0;
  const hLambda = Math.max(0.45, Math.min(3.4, 1.35 + diff * 0.55 + homeBoost));
  const aLambda = Math.max(0.35, Math.min(3.2, 1.25 - diff * 0.55));

  const h = sampleGoals(hLambda);
  const a = sampleGoals(aLambda);
  let hp: number | null = null;
  let ap: number | null = null;

  if (match.stage === 'knockout' && h === a) {
    hp = 3 + Math.floor(Math.random() * 3);
    ap = 3 + Math.floor(Math.random() * 3);
    if (hp === ap) {
      if (Math.random() < 0.5) hp++;
      else ap++;
    }
  }
  return recordMatchResult(cup, matchId, h, a, hp, ap);
}

export function isHumanMatch(cup: TournamentState, match: TournamentMatch): boolean {
  if (!match.homeTeamId || !match.awayTeamId || match.played) return false;
  if (cup.mode === 'local2p') return true;
  const h = cup.teams.find((t) => t.id === match.homeTeamId);
  const a = cup.teams.find((t) => t.id === match.awayTeamId);
  return Boolean(h?.isHuman || a?.isHuman);
}

export function isPlayerEliminated(cup: TournamentState): boolean {
  if (cup.mode !== 'ai') return false;
  const humanTeam = cup.teams.find((t) => t.isHuman);
  if (!humanTeam) return false;

  // Knocked out in knockout stage
  const lostKo = cup.matches.some(
    (m) =>
      m.stage === 'knockout' &&
      m.played &&
      (m.homeTeamId === humanTeam.id || m.awayTeamId === humanTeam.id) &&
      m.winnerId !== humanTeam.id,
  );
  if (lostKo) return true;

  // Eliminated in group stage once knockout bracket is seeded
  if (cup.formatType === 'group_knockout' && cup.knockoutSeeded) {
    const inKo = cup.matches.some(
      (m) =>
        m.stage === 'knockout' &&
        (m.homeTeamId === humanTeam.id || m.awayTeamId === humanTeam.id),
    );
    if (!inKo) return true;
  }

  return false;
}

export function findNextPlayableMatch(cup: TournamentState): TournamentMatch | null {
  if (cup.formatType === 'league') {
    for (let r = 0; r < cup.totalRounds; r++) {
      const m = cup.matches.find(
        (x) =>
          x.stage === 'league' &&
          x.roundIndex === r &&
          !x.played &&
          x.homeTeamId &&
          x.awayTeamId &&
          isHumanMatch(cup, x),
      );
      if (m) return m;
    }
    return null;
  }

  if (cup.formatType === 'group_knockout' && !cup.knockoutSeeded) {
    for (let r = 0; r < 3; r++) {
      const m = cup.matches.find(
        (x) =>
          x.stage === 'group' &&
          x.roundIndex === r &&
          !x.played &&
          x.homeTeamId &&
          x.awayTeamId &&
          isHumanMatch(cup, x),
      );
      if (m) return m;
    }
    return null;
  }

  for (let r = 0; r < cup.totalRounds; r++) {
    const m = cup.matches.find(
      (x) =>
        x.stage === 'knockout' &&
        x.roundIndex === r &&
        !x.played &&
        x.homeTeamId &&
        x.awayTeamId &&
        isHumanMatch(cup, x),
    );
    if (m) return m;
  }
  return null;
}

export function getActiveLeagueRound(cup: TournamentState): number {
  for (let r = 0; r < cup.totalRounds; r++) {
    const hasUnplayed = cup.matches.some((m) => m.stage === 'league' && m.roundIndex === r && !m.played);
    if (hasUnplayed) return r;
  }
  return Math.max(0, cup.totalRounds - 1);
}

export function getActiveGroupRound(cup: TournamentState): number {
  for (let r = 0; r < 3; r++) {
    const hasUnplayed = cup.matches.some((m) => m.stage === 'group' && m.roundIndex === r && !m.played);
    if (hasUnplayed) return r;
  }
  return 2;
}

export function simulateAiMatchesInCurrentRound(cup: TournamentState): TournamentState {
  let next = cup;

  if (next.formatType === 'league') {
    const r = getActiveLeagueRound(next);
    const aiMatches = next.matches.filter(
      (m) =>
        m.stage === 'league' &&
        m.roundIndex === r &&
        !m.played &&
        m.homeTeamId &&
        m.awayTeamId &&
        !isHumanMatch(next, m),
    );
    for (const m of aiMatches) {
      next = simulateAiMatch(next, m.id);
    }
    return next;
  }

  if (next.formatType === 'group_knockout' && !next.knockoutSeeded) {
    const r = getActiveGroupRound(next);
    const aiMatches = next.matches.filter(
      (m) =>
        m.stage === 'group' &&
        m.roundIndex === r &&
        !m.played &&
        m.homeTeamId &&
        m.awayTeamId &&
        !isHumanMatch(next, m),
    );
    for (const m of aiMatches) {
      next = simulateAiMatch(next, m.id);
    }
    return next;
  }

  for (let r = 0; r < next.totalRounds; r++) {
    const aiMatches = next.matches.filter(
      (m) =>
        m.stage === 'knockout' &&
        m.roundIndex === r &&
        !m.played &&
        m.homeTeamId &&
        m.awayTeamId &&
        !isHumanMatch(next, m),
    );
    if (aiMatches.length > 0) {
      for (const m of aiMatches) {
        next = simulateAiMatch(next, m.id);
      }
      break;
    }
  }
  return next;
}

export function simulateAiMatchesInMatchRound(
  cup: TournamentState,
  matchId: string,
): TournamentState {
  if (cup.mode !== 'ai') return cup;
  const ref = cup.matches.find((m) => m.id === matchId);
  if (!ref) return cup;
  let next = cup;
  const targets = next.matches.filter(
    (m) =>
      m.stage === ref.stage &&
      m.roundIndex === ref.roundIndex &&
      !m.played &&
      m.homeTeamId &&
      m.awayTeamId &&
      !isHumanMatch(next, m),
  );
  for (const m of targets) {
    next = simulateAiMatch(next, m.id);
  }
  return next;
}

export function simulateAllRemainingAiMatches(cup: TournamentState): TournamentState {
  let next = cup;
  let guard = 0;
  while (guard < 600) {
    guard++;
    const aiMatch = next.matches.find(
      (m) => !m.played && m.homeTeamId && m.awayTeamId && !isHumanMatch(next, m),
    );
    if (!aiMatch) break;
    next = simulateAiMatch(next, aiMatch.id);
  }
  return next;
}

function normalizeTournament(raw: Partial<TournamentState>): TournamentState | null {
  if (!raw || !Array.isArray(raw.teams) || !Array.isArray(raw.matches)) return null;
  const formatType: TournamentFormatType = raw.formatType ?? 'knockout';
  return {
    ...(raw as TournamentState),
    id: raw.id || `cup_${Date.now().toString(36)}`,
    competitionId: raw.competitionId ?? 'custom',
    formatType,
    updatedAt: raw.updatedAt ?? raw.createdAt ?? Date.now(),
    matches: raw.matches.map((m) => ({
      ...m,
      stage: m.stage ?? 'knockout',
    })),
  };
}

export function loadSavedTournaments(): TournamentState[] {
  try {
    const rawList = localStorage.getItem(SAVED_LIST_KEY);
    if (rawList) {
      const arr = JSON.parse(rawList);
      if (Array.isArray(arr)) {
        return arr
          .map((item) => normalizeTournament(item))
          .filter((x): x is TournamentState => x !== null)
          .sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));
      }
    }
    // Migrate legacy single-tournament storage
    const legacy = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = normalizeTournament(JSON.parse(legacy));
      if (parsed) {
        saveTournamentList([parsed], parsed.id);
        return [parsed];
      }
    }
  } catch {}
  return [];
}

export function loadActiveTournamentId(): string | null {
  try {
    const id = localStorage.getItem(ACTIVE_ID_KEY);
    return id || null;
  } catch {
    return null;
  }
}

export function saveTournamentList(list: TournamentState[], activeId: string | null): void {
  try {
    localStorage.setItem(SAVED_LIST_KEY, JSON.stringify(list));
    if (activeId) {
      localStorage.setItem(ACTIVE_ID_KEY, activeId);
      const active = list.find((t) => t.id === activeId);
      if (active) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(active));
      }
    } else {
      localStorage.removeItem(ACTIVE_ID_KEY);
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {}
}

export function upsertTournament(
  list: TournamentState[],
  cup: TournamentState,
): TournamentState[] {
  const stamped: TournamentState = { ...cup, updatedAt: Date.now() };
  const others = list.filter((t) => t.id !== cup.id);
  return [stamped, ...others];
}

export function removeSavedTournament(
  list: TournamentState[],
  id: string,
): TournamentState[] {
  return list.filter((t) => t.id !== id);
}

export function getTournamentProgressLabel(cup: TournamentState): string {
  if (cup.championId) {
    const champ = cup.teams.find((t) => t.id === cup.championId);
    return champ ? `Đã kết thúc · Vô địch: ${champ.name}` : 'Đã kết thúc';
  }
  if (cup.formatType === 'league') {
    const r = getActiveLeagueRound(cup);
    return `Vòng ${r + 1}/${cup.totalRounds}`;
  }
  if (cup.formatType === 'group_knockout' && !cup.knockoutSeeded) {
    const r = getActiveGroupRound(cup);
    return `Vòng bảng · Lượt ${r + 1}/3`;
  }
  for (let r = 0; r < cup.totalRounds; r++) {
    const pending = cup.matches.some((m) => m.stage === 'knockout' && m.roundIndex === r && !m.played);
    if (pending) return getKnockoutRoundLabel(r, cup.totalRounds);
  }
  return 'Đang diễn ra';
}

export function saveTournament(cup: TournamentState | null): void {
  const list = loadSavedTournaments();
  if (!cup) {
    saveTournamentList(list, null);
  } else {
    const next = upsertTournament(list, cup);
    saveTournamentList(next, cup.id);
  }
}

export function loadTournament(): TournamentState | null {
  const list = loadSavedTournaments();
  const activeId = loadActiveTournamentId();
  if (activeId) {
    const found = list.find((t) => t.id === activeId);
    if (found) return found;
  }
  return null;
}
